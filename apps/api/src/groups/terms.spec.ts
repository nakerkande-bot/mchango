import { termsHash } from './terms.js';

describe('empreinte du règlement', () => {
  const base = {
    groupId: '11111111-1111-4111-8111-111111111111',
    currency: 'CDF',
    amountMinor: 20000,
    frequency: 'weekly',
    startDate: '2026-11-02',
    payoutMode: 'direct_to_beneficiary',
    order: [
      { membershipId: 'a', turnOrder: 1 },
      { membershipId: 'b', turnOrder: 2 },
    ],
  };
  const mpesa = { operator: 'mpesa' as const, phone: '+243990000001', holderName: 'Joseph' };
  const airtel = { operator: 'airtel' as const, phone: '+243990000002', holderName: 'Joseph' };
  const collect = { ...base, payoutMode: 'president' };

  it('paiement direct : inchangée, pour que les règlements déjà signés restent valables', () => {
    expect(termsHash(base)).toBe('5fc4421af74942423f0ce3d41505ced14ec94d3a4e83383223e2f0815caea568');
    expect(termsHash({ ...base, collectionAccounts: [] })).toBe(termsHash(base));
  });

  it('le président collecte : chaque numéro, opérateur et nom compte, pas leur ordre', () => {
    const hash = termsHash({ ...collect, collectionAccounts: [mpesa, airtel] });
    expect(hash).toBe(termsHash({ ...collect, collectionAccounts: [airtel, mpesa] }));
    const others = [[mpesa], [{ ...mpesa, phone: '+243990000003' }, airtel], [{ ...mpesa, holderName: 'Voleur' }, airtel]];
    for (const accounts of others) expect(termsHash({ ...collect, collectionAccounts: accounts })).not.toBe(hash);
    expect(hash).not.toBe(termsHash(base));
  });
});
