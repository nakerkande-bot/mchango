import { randomUUID } from 'node:crypto';
import { newPhone, type TestApi, type TestSession } from './helpers.js';
import { auth, Tontines, type Member, type Tontine } from './tontines.js';

export const account = (operator = 'mpesa', holderName = 'Joseph Kabila Test') => ({ operator, phone: newPhone(), holderName });

let tx = 0;
export const txRef = () => `PC${Date.now()}${tx++}`;

/** Tontines où le président collecte (spec/president-collecteur.md). Le premier membre est le président. */
export class CollectorTontines {
  readonly t: Tontines;

  constructor(private readonly api: TestApi) {
    this.t = new Tontines(api);
  }

  async people(n: number) {
    const people: TestSession[] = [];
    for (let i = 0; i < n; i++) people.push(await this.t.signUp(['Joseph', 'Marie', 'Paul', 'Aline', 'Sarah'][i]));
    return people;
  }

  async started(n: number, collectionAccounts = [account()], overrides: object = {}) {
    return this.t.started(await this.people(n), { payoutMode: 'president', collectionAccounts, ...overrides });
  }

  async get(who: TestSession, path: string, status = 200) {
    return (await this.api.http().get(path).set(auth(who)).expect(status)).body;
  }

  async post(who: TestSession, path: string, body: object, status: number) {
    return (await this.api.http().post(path).set(auth(who)).send(body).expect(status)).body;
  }

  /** Le membre dit « J'ai payé » sur le premier numéro du président. */
  async pay({ groupId }: Tontine, turn: number, payer: Member, overrides: object = {}, status = 201) {
    const [first] = (await this.get(payer.session, `/groups/${groupId}`)).collectionAccounts;
    const body = { amountMinor: 20000, method: first?.operator ?? 'mpesa', collectionAccountId: first?.id, txReference: txRef(), offlineId: randomUUID(), ...overrides };
    return this.post(payer.session, `/groups/${groupId}/cycles/${turn}/contributions`, body, status);
  }

  async confirm(contribution: { id: string; txReference: string | null }, who: Member, status = 200) {
    const body = { decision: 'confirm', riskAcknowledged: true, receivedTxReference: contribution.txReference ?? undefined };
    return this.post(who.session, `/contributions/${contribution.id}/decisions`, body, status);
  }

  /** Tous les membres qui doivent payer paient, et le président confirme chacun. */
  async collect(tontine: Tontine, turn: number) {
    const [president, ...others] = tontine.members;
    for (const payer of others.filter((m) => m !== tontine.members[turn - 1])) {
      await this.confirm(await this.pay(tontine, turn, payer), president);
    }
  }

  remit({ groupId }: Tontine, turn: number, who: Member, overrides: object = {}, status = 201) {
    return this.post(who.session, `/groups/${groupId}/cycles/${turn}/remittance`, { method: 'mpesa', txReference: txRef(), offlineId: randomUUID(), ...overrides }, status);
  }

  answer(id: string, who: Member, body: object, status = 200) {
    return this.post(who.session, `/remittances/${id}/decisions`, body, status);
  }

  async payTurn(tontine: Tontine, turn: number) {
    await this.collect(tontine, turn);
    if (turn > 1) await this.answer((await this.remit(tontine, turn, tontine.members[0])).id, tontine.members[turn - 1], { decision: 'confirm' });
  }

  cycle({ groupId }: Tontine, turn: number, who: Member) {
    return this.get(who.session, `/groups/${groupId}/cycles/${turn}`);
  }

  /** Recule une déclaration ou un début de tour de [hours] heures (personne n'attend 48 h dans un test). */
  async age(table: 'contributions' | 'cycles', id: string, hours: number) {
    const column = table === 'cycles' ? 'opened_at' : 'declared_at';
    await this.sql(`UPDATE ${table} SET ${column} = ${column} - make_interval(hours => $2) WHERE id = $1`, [id, hours]);
  }

  sql(text: string, params: unknown[] = []) {
    return this.api.db.transaction({ type: 'system' }, (q) => q.query<Record<string, unknown>>(text, params));
  }
}
