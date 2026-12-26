import { TestApi, type TestSession } from './helpers.js';
import { auth, day, type Member, Tontines } from './tontines.js';

// spec/scores.md
describe('Scores (e2e)', () => {
  let api: TestApi;
  let t: Tontines;

  beforeAll(async () => {
    api = await TestApi.start();
    t = new Tontines(api);
  });
  afterAll(async () => {
    await api.close();
  });

  const scores = async (groupId: string, who: TestSession) =>
    (await api.http().get(`/groups/${groupId}/scores`).set(auth(who)).expect(200)).body as {
      tontine: { score: number | null; level: string | null };
      privateScores: boolean;
      members: { membershipId: string; score: number | null; level: string | null }[];
      mine: object;
    };
  const scoreOf = async (groupId: string, who: Member, viewer = who) =>
    (await scores(groupId, viewer.session)).members.find((m) => m.membershipId === who.id)!.score;

  it('à temps, en retard, manquée ; en attente et trop ancienne ne comptent pas ; toutes les tontines comptent', async () => {
    const people = [await t.signUp('Mama Furaha'), await t.signUp('Papa Jean'), await t.signUp('Mama Neema'), await t.signUp('Papa Kabila')];
    const { groupId, members } = await t.started(people);
    const [furaha, jean, neema, kabila] = members;

    const empty = await scores(groupId, people[1]);
    expect(empty.tontine).toEqual({ score: null, level: null });
    expect(empty.members).toHaveLength(4);
    expect(empty.members.every((m) => m.score === null)).toBe(true);

    for (const payer of [jean, neema, kabila]) await t.decide(await t.declare(groupId, 1, payer), furaha, 'confirm');
    expect((await scores(groupId, people[0])).tontine).toEqual({ score: 100, level: 'excellent' });

    // Tour 2 échu : Neema paie en retard, Kabila attend la confirmation, Furaha n'a rien déclaré
    await t.moveTurn(groupId, 2, day(-2));
    const late = await t.declare(groupId, 2, neema);
    await t.decide(late, jean, 'confirm');
    await t.decide(late, furaha, 'validate');
    await t.declare(groupId, 2, kabila);
    expect((await scores(groupId, people[0])).tontine).toEqual({ score: 70, level: 'fair' });
    expect(await scoreOf(groupId, neema)).toBeNull(); // 2 cotisations seulement

    await t.moveTurn(groupId, 4, day(-2));
    expect((await scores(groupId, people[2])).mine).toEqual({ onTime: 1, late: 1, missed: 1, rejected: 0 });
    expect(await scoreOf(groupId, neema, jean)).toBe(50);

    // Une autre tontine de Neema change son score, pas celui de la première tontine
    const before = (await scores(groupId, people[0])).tontine;
    const other = await t.started([await t.signUp('Mama Zawadi'), people[2]]);
    await t.moveTurn(other.groupId, 1, day(-2));
    expect(await scoreOf(groupId, neema, jean)).toBe(38);
    expect((await scores(groupId, people[0])).tontine).toEqual(before);

    // Plus de 24 mois : oublié
    await t.moveTurn(groupId, 4, day(-800));
    expect((await scores(groupId, people[0])).tontine.score).toBe(70);
  });

  it('refus : un non-membre ne voit rien ; sans connexion non plus', async () => {
    const { groupId } = await t.started([await t.signUp('Mama Furaha'), await t.signUp('Papa Jean')]);
    const stranger = await t.signUp('Papa Curieux');
    await api.http().get(`/groups/${groupId}/scores`).set(auth(stranger)).expect(404);
    await api.http().get(`/groups/${groupId}/scores`).expect(401);
  });

  it('avant la signature : visible des membres ; travailleurs : le président et soi-même seulement', async () => {
    const people = [await t.signUp('Mama Furaha'), await t.signUp('Papa Jean'), await t.signUp('Mama Neema')];
    const { groupId, members } = await t.started(people, { category: 'workers' });
    const colleague = await scores(groupId, people[1]);
    expect(colleague.privateScores).toBe(true);
    expect(colleague.members.map((m) => m.membershipId)).toEqual([members[1].id]);
    const president = await scores(groupId, people[0]);
    expect(president.privateScores).toBe(false);
    expect(president.members).toHaveLength(3);

    const draft = (
      await api.http().post('/groups').set(auth(people[0]))
        .send({ name: 'Brouillon', currency: 'CDF', contributionAmountMinor: 20000, frequency: 'weekly', startDate: day(1) }).expect(201)
    ).body.id as string;
    expect((await scores(draft, people[0])).members).toHaveLength(1);
  });
});
