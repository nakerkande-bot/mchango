import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { appendAudit, Db, isUniqueViolation, type Queryable, type Actor } from '../infra/database.js';
import { activeMembership, requireMember, TODAY_DRC_SQL } from '../groups/membership.js';
import { cashWitness, payerMarkedByPresident } from './cash.js';
import { toContribution, CONTRIBUTION_COLUMNS, type ContributionRow, type PayMethod } from './contribution.js';
import { findCycle } from './cycle-lookup.js';
import { normalizeTxReference } from './tx-reference.js';
import { assessContribution, type RiskLevel, type SmsCheck } from './risk.js';

type UserActor = Actor & { id: string };

export interface DeclareInput {
  method: PayMethod;
  txReference?: string;
  amountMinor: number;
  witnessMembershipId?: string;
  /** Le président marque les espèces payées chez lui par ce membre. Absent : je déclare mon paiement. */
  payerMembershipId?: string;
  /** Identifiant généré par l'app : renvoyer la même déclaration (hors ligne, réseau coupé) ne crée pas de doublon. */
  offlineId: string;
  /** Ce que l'app a constaté sur le SMS collé (couche 1) ; sert au score de risque. */
  smsCheck?: SmsCheck;
}

export interface DecisionInput {
  decision: 'confirm' | 'witness' | 'validate' | 'dispute';
  note?: string;
  /** Déclaration orange ou rouge : le bénéficiaire atteste avoir vérifié son solde (ou l'argent en main). */
  riskAcknowledged?: boolean;
  /** Déclaration rouge (mobile money) : l'ID lu dans le SMS reçu par le bénéficiaire. */
  receivedTxReference?: string;
}

/** Refus de confirmer tant que la vérification demandée par le niveau de risque n'est pas faite. */
export class RiskCheckRequired extends ConflictException {
  constructor(level: RiskLevel, message: string) {
    super({ message, code: 'risk_check_required', level });
  }
}

/** Déclarer un paiement et y répondre : les seules écritures sur les cotisations. */
@Injectable()
export class ContributionsService {
  constructor(private readonly db: Db) {}

  /** Le payeur déclare avoir payé le bénéficiaire du tour, ou le président marque des espèces payées chez lui. */
  async declare(actor: UserActor, groupId: string, cycleNumber: number, input: DeclareInput) {
    const result = await this.db
      .transaction(actor, async (q) => {
        // Verrou partagé : l'équipe ne retire pas un participant pendant qu'un paiement se déclare
        await q.query('SELECT 1 FROM groups WHERE id = $1 FOR SHARE', [groupId]);
        const me = await requireMember(q, actor.id, groupId);
        const group = await q.query<{ status: string; amount: string; currency: string }>(
          `SELECT status, contribution_amount_minor AS amount, currency FROM groups WHERE id = $1`,
          [groupId],
        );
        if (group.rows[0].status !== 'active') {
          throw new ConflictException(
            group.rows[0].status === 'draft'
              ? "Le groupe n'a pas encore démarré."
              : 'Le groupe est terminé.',
          );
        }
        const cycle = await findCycle(q, groupId, cycleNumber);
        if (cycle.status === 'completed' || cycle.status === 'cancelled') {
          throw new ConflictException('Ce tour est clos.');
        }

        const forOther = input.payerMembershipId !== undefined && input.payerMembershipId.toLowerCase() !== me.id;
        const payer = forOther
          ? await payerMarkedByPresident(q, groupId, me, input.payerMembershipId!.toLowerCase(), cycle.beneficiary_membership_id, input.method)
          : me;

        // Renvoi de la même déclaration (réseau coupé, nouvel essai) : on rend l'existante
        const existing = await q.query<ContributionRow>(
          `SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE offline_id = $1`,
          [input.offlineId],
        );
        if (existing.rows[0]) {
          if (existing.rows[0].payer_membership_id !== payer.id) {
            throw new ConflictException('Identifiant de déclaration déjà utilisé.');
          }
          return { contribution: existing.rows[0], replayed: true };
        }

        if (payer.id === cycle.beneficiary_membership_id) {
          throw new BadRequestException('Vous êtes le bénéficiaire de ce tour : vous ne cotisez pas pour vous-même.');
        }
        if (input.amountMinor !== Number(group.rows[0].amount)) {
          throw new BadRequestException(
            `Le montant doit être celui du groupe : ${group.rows[0].amount} (${group.rows[0].currency}, unités mineures).`,
          );
        }

        let txReference: string | null = null;
        let witness: string | null = null;
        if (input.method === 'cash') {
          witness = await cashWitness(q, groupId, payer.id, cycle.beneficiary_membership_id, input.witnessMembershipId);
        } else {
          if (input.witnessMembershipId) {
            throw new BadRequestException('Le témoin ne concerne que les paiements en espèces.');
          }
          txReference = normalizeTxReference(input.txReference ?? '');
          if (!txReference) {
            throw new BadRequestException(
              "L'ID de transaction est obligatoire pour un paiement mobile money (5 à 30 lettres ou chiffres).",
            );
          }
        }

        const inserted = await q.query<ContributionRow>(
          `INSERT INTO contributions (cycle_id, group_id, payer_membership_id, receiver_membership_id,
                                      witness_membership_id, amount_minor, method, tx_reference,
                                      is_late, offline_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date < ${TODAY_DRC_SQL}, $10)
           RETURNING ${CONTRIBUTION_COLUMNS}`,
          [
            cycle.id,
            groupId,
            payer.id,
            cycle.beneficiary_membership_id,
            witness,
            input.amountMinor,
            input.method,
            txReference,
            cycle.due_date,
            input.offlineId,
          ],
        );
        await assessContribution(q, { ...inserted.rows[0], due_date: cycle.due_date }, input.smsCheck);
        // Le président qui marque le paiement dit par là même qu'il l'a vu : on ne le lui redemande pas
        if (forOther) {
          await q.query(`INSERT INTO confirmations (contribution_id, confirmed_by, decision) VALUES ($1, $2, 'witness')`, [
            inserted.rows[0].id,
            me.id,
          ]);
        }
        return { contribution: inserted.rows[0], replayed: false };
      })
      .catch((e: unknown) => {
        if (isUniqueViolation(e, 'uq_contrib_txref')) {
          throw new ConflictException('Cet ID de transaction a déjà été utilisé pour une autre cotisation.');
        }
        if (isUniqueViolation(e, 'uq_contrib_active_per_payer')) {
          throw new ConflictException(
            input.payerMembershipId ? 'Ce paiement est déjà marqué.' : 'Vous avez déjà déclaré une cotisation pour ce tour.',
          );
        }
        throw e;
      });
    return { ...toContribution(result.contribution), replayed: result.replayed };
  }

  /**
   * Réponse à une déclaration :
   *   confirm : le bénéficiaire a bien reçu ;
   *   witness : le témoin a vu la remise en espèces ;
   *   validate : le président valide, après le bénéficiaire ;
   *   dispute : contestation (motif obligatoire), par tout membre autre que le payeur.
   * La base vérifie elle-même qui a le droit de répondre (db/032_president_validation.sql).
   */
  async decide(actor: UserActor, contributionId: string, input: DecisionInput) {
    return this.db.transaction(actor, async (q) => {
      const found = await q.query<ContributionRow>(
        `SELECT ${CONTRIBUTION_COLUMNS} FROM contributions WHERE id = $1 FOR UPDATE`,
        [contributionId],
      );
      const c = found.rows[0];
      const me = c ? await activeMembership(q, actor.id, c.group_id) : null;
      if (!c || !me) throw new NotFoundException('Cotisation introuvable.');

      if (input.decision === 'dispute') {
        if (me.id === c.payer_membership_id) {
          throw new ForbiddenException('Le payeur ne conteste pas sa propre cotisation.');
        }
        if (!input.note?.trim()) throw new BadRequestException('Expliquez la contestation.');
        // Sinon le président pourrait valider un paiement que le bénéficiaire vient de contester
        if (me.id === c.receiver_membership_id && (await this.answers(q, c)).received) {
          throw new ConflictException('Vous avez déjà confirmé avoir reçu ce paiement.');
        }
        if (c.status !== 'declared') {
          throw new ConflictException(`Cette cotisation ne peut plus être contestée (statut : ${c.status}).`);
        }
      } else {
        if (c.status !== 'declared' && c.status !== 'disputed') {
          throw new ConflictException(`Cette cotisation est déjà ${c.status === 'confirmed' ? 'confirmée' : 'rejetée'}.`);
        }
        if (input.decision === 'confirm' && me.id !== c.receiver_membership_id) {
          throw new ForbiddenException('Seul le bénéficiaire du tour confirme avoir reçu le paiement.');
        }
        if (input.decision === 'confirm') {
          await this.requireStarted(q, c);
          await this.checkRisk(q, actor, c, input);
        }
        if (input.decision === 'witness' && me.id !== c.witness_membership_id) {
          throw new ForbiddenException('Seul le témoin désigné confirme la remise en espèces.');
        }
        if (input.decision === 'validate') {
          const { received, needsPresident } = await this.answers(q, c);
          if (me.role !== 'president' || !needsPresident) {
            throw new ForbiddenException('Seul le président valide un paiement entre deux autres membres.');
          }
          if (!received) throw new ConflictException("Le bénéficiaire doit d'abord confirmer avoir reçu l'argent.");
        }
      }

      await q
        .query(
          `INSERT INTO confirmations (contribution_id, confirmed_by, decision, note)
           VALUES ($1, $2, $3, $4)`,
          [c.id, me.id, input.decision, input.note?.trim() || null],
        )
        .catch((e: unknown) => {
          if (isUniqueViolation(e, 'uq_confirmations_once')) {
            throw new ConflictException('Vous avez déjà donné cette réponse.');
          }
          throw e;
        });

      let status: ContributionRow['status'] = c.status;
      if (input.decision === 'dispute') {
        await q.query(
          `INSERT INTO disputes (contribution_id, opened_by, reason) VALUES ($1, $2, $3)`,
          [c.id, me.id, input.note!.trim()],
        );
        status = 'disputed';
      } else if (await this.hasRequiredConfirmations(q, c)) {
        status = 'confirmed';
        // Une confirmation du bénéficiaire après contestation clôt la contestation
        await q.query(
          `UPDATE disputes SET status = 'resolved_confirmed', resolved_at = now()
           WHERE contribution_id = $1 AND status = 'open'`,
          [c.id],
        );
      }
      if (status !== c.status) {
        // Le numéro de reçu naît avec la confirmation, dans la même écriture (donc journalisé)
        await q.query(
          `UPDATE contributions SET status = $2::contribution_status,
             receipt_number = CASE WHEN $2 = 'confirmed' THEN nextval('receipt_number_seq') END
           WHERE id = $1`,
          [c.id, status],
        );
      }
      const cycleStatus = status === 'confirmed' ? await this.closeCycleIfComplete(q, c.cycle_id) : null;
      return { ...toContribution({ ...c, status }), cycleStatus };
    });
  }

  /**
   * Orange : le bénéficiaire coche « j'ai vérifié mon solde ». Rouge (mobile money) : il doit en
   * plus donner l'ID lu dans le SMS de l'argent reçu, identique à celui déclaré. La vérification
   * est journalisée dans la chaîne globale (pas dans celle du groupe, que le payeur voit).
   */
  private async checkRisk(q: Queryable, actor: UserActor, c: ContributionRow, input: DecisionInput) {
    const { rows } = await q.query<{ level: RiskLevel }>(
      'SELECT level FROM contribution_risk WHERE contribution_id = $1',
      [c.id],
    );
    const level = rows[0]?.level ?? 'green';
    if (level === 'green') return;
    if (!input.riskAcknowledged) {
      throw new RiskCheckRequired(level, "Vérifiez votre solde (ou l'argent reçu en main) avant de confirmer.");
    }
    let smsVerified = false;
    if (level === 'red' && c.method !== 'cash') {
      const received = normalizeTxReference(input.receivedTxReference ?? '');
      if (!received) {
        throw new RiskCheckRequired(level, "Collez le SMS de l'argent reçu : sans lui, ce paiement ne peut pas être confirmé.");
      }
      if (received !== c.tx_reference) {
        throw new RiskCheckRequired(level, "L'ID de votre SMS ne correspond pas à celui déclaré. Ne confirmez pas : contestez ou appelez le payeur.");
      }
      smsVerified = true;
    }
    await appendAudit(q, {
      groupId: null,
      actor,
      action: 'contribution.risk_checked',
      payload: { contribution_id: c.id, level, acknowledged: true, sms_verified: smsVerified },
    });
  }

  /** Un tour se confirme quand il a commencé : sinon il finirait avant le précédent. Payer en avance reste permis. */
  private async requireStarted(q: Queryable, c: ContributionRow) {
    const { rows } = await q.query<{ status: string }>('SELECT status FROM cycles WHERE id = $1', [c.cycle_id]);
    if (rows[0].status === 'upcoming') {
      throw new ConflictException("Ce tour n'a pas encore commencé : le tour précédent doit d'abord être terminé.");
    }
  }

  /** Qui a déjà répondu, et si la validation du président est demandée. */
  private async answers(q: Queryable, c: ContributionRow) {
    const { rows } = await q.query<{ received: boolean; witnessed: boolean; validated: boolean; needs_president: boolean }>(
      `SELECT coalesce(bool_or(f.decision = 'confirm' AND f.confirmed_by = k.receiver_membership_id), false) AS received,
              coalesce(bool_or(f.decision = 'witness' AND f.confirmed_by = k.witness_membership_id), false) AS witnessed,
              coalesce(bool_or(f.decision = 'validate'), false) AS validated,
              contribution_needs_president(k) AS needs_president
       FROM contributions k LEFT JOIN confirmations f ON f.contribution_id = k.id
       WHERE k.id = $1 GROUP BY k.id`,
      [c.id],
    );
    const { needs_president: needsPresident, ...given } = rows[0];
    return { ...given, needsPresident };
  }

  private async hasRequiredConfirmations(q: Queryable, c: ContributionRow): Promise<boolean> {
    const a = await this.answers(q, c);
    return a.received && (c.method !== 'cash' || a.witnessed) && (!a.needsPresident || a.validated);
  }

  /** Tous les membres ont payé : le tour est clos, le suivant s'ouvre ; après le dernier, le groupe est terminé. */
  private async closeCycleIfComplete(q: Queryable, cycleId: string): Promise<string> {
    const { rows } = await q.query<{ group_id: string; done: boolean }>(
      `SELECT c.group_id,
              (SELECT count(*) FROM contributions k WHERE k.cycle_id = c.id AND k.status = 'confirmed')
                >= (SELECT count(*) - 1 FROM memberships m
                    WHERE m.group_id = c.group_id AND m.status = 'active') AS done
       FROM cycles c WHERE c.id = $1 FOR UPDATE`,
      [cycleId],
    );
    const cycle = rows[0];
    if (!cycle.done) return 'open';
    await q.query(`UPDATE cycles SET status = 'completed' WHERE id = $1`, [cycleId]);
    const next = await q.query(
      `UPDATE cycles SET status = 'open'
       WHERE group_id = $1 AND status = 'upcoming' AND cycle_number =
             -- Le premier tour à venir : ceux annulés (participant retiré) ou déjà terminés sont sautés
             (SELECT min(cycle_number) FROM cycles WHERE group_id = $1 AND status = 'upcoming')
         -- Un seul tour en cours à la fois
         AND NOT EXISTS (SELECT 1 FROM cycles WHERE group_id = $1 AND status = 'open')`,
      [cycle.group_id],
    );
    if (next.rowCount === 0) {
      const remaining = await q.query(
        `SELECT 1 FROM cycles WHERE group_id = $1 AND status NOT IN ('completed', 'cancelled')`,
        [cycle.group_id],
      );
      if (remaining.rowCount === 0) {
        await q.query(`UPDATE groups SET status = 'closed' WHERE id = $1`, [cycle.group_id]);
      }
    }
    return 'completed';
  }
}
