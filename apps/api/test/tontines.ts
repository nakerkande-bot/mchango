import { randomUUID } from 'node:crypto';
import { TestApi, type TestSession } from './helpers.js';

export interface Member {
  session: TestSession;
  id: string;
}
export interface Tontine {
  groupId: string;
  members: Member[];
}

export const auth = (s: TestSession) => ({ Authorization: `Bearer ${s.accessToken}` });
export const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
let tx = 0;

/** Tontines démarrées et payées, pour les tests qui commencent après. */
export class Tontines {
  /** ID de transaction de chaque déclaration, comme dans le SMS du bénéficiaire. */
  private readonly references = new Map<string, string>();

  constructor(private readonly api: TestApi) {}

  async signUp(name: string) {
    return (await this.api.signUp(undefined, undefined, name)).session;
  }

  /** Chacun reçoit dans l'ordre donné ; le premier est président. */
  async started(sessions: TestSession[], overrides: object = {}): Promise<Tontine> {
    const { api } = this;
    const [president, ...others] = sessions;
    const body = { name: 'Likelemba', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: day(1), ...overrides };
    const groupId = (await api.http().post('/groups').set(auth(president)).send(body).expect(201)).body.id as string;
    const { code } = (await api.http().post(`/groups/${groupId}/invitations`).set(auth(president)).send({}).expect(201)).body;
    for (const s of others) await api.http().post('/groups/join').set(auth(s)).send({ code, acceptRules: true }).expect(200);
    const members = await this.members(groupId, sessions);
    await api.http().put(`/groups/${groupId}/turn-order`).set(auth(president)).send({ membershipIds: members.map((m) => m.id) }).expect(200);
    await api.signTerms(groupId, sessions);
    await api.http().post(`/groups/${groupId}/start`).set(auth(president)).expect(200);
    return { groupId, members };
  }

  async members(groupId: string, sessions: TestSession[]): Promise<Member[]> {
    const detail = (await this.api.http().get(`/groups/${groupId}`).set(auth(sessions[0])).expect(200)).body;
    return sessions.map((session) => ({
      session,
      id: detail.members.find((m: { userId: string }) => m.userId === session.userId).membershipId,
    }));
  }

  async declare(groupId: string, turn: number, payer: Member) {
    const body = { amountMinor: 20000, method: 'mpesa', txReference: `MP${Date.now()}${tx++}`, offlineId: randomUUID() };
    const res = await this.api.http().post(`/groups/${groupId}/cycles/${turn}/contributions`).set(auth(payer.session)).send(body).expect(201);
    this.references.set(res.body.id, body.txReference);
    return res.body.id as string;
  }

  decide(id: string, who: Member, decision: string) {
    // Paiements rapprochés : le contrôle anti-fraude demande au bénéficiaire de vérifier son SMS
    const checks = decision === 'confirm' ? { riskAcknowledged: true, receivedTxReference: this.references.get(id) } : {};
    return this.api.http().post(`/contributions/${id}/decisions`).set(auth(who.session)).send({ decision, ...checks }).expect(200);
  }

  /** Tout le monde paie le tour, et chacun confirme sa part. */
  async payTurn({ groupId, members }: Tontine, turn: number) {
    const receiver = members[turn - 1];
    for (const payer of members.filter((m) => m !== receiver)) {
      const id = await this.declare(groupId, turn, payer);
      await this.decide(id, receiver, 'confirm');
      if (receiver !== members[0] && payer !== members[0]) await this.decide(id, members[0], 'validate');
    }
  }

  moveTurn(groupId: string, turn: number, date: string) {
    return this.api.db.transaction({ type: 'system' }, (q) =>
      q.query('UPDATE cycles SET due_date = $3 WHERE group_id = $1 AND cycle_number = $2', [groupId, turn, date]),
    );
  }
}
