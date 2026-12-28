// Vitrine pour les visuels (affiches, captures) : l'app branchée sur des données d'exemple,
// sans serveur ni compte réel. Jamais livrée aux membres.
//   flutter build web -t tool/showcase.dart -o build/showcase
// puis ouvrir index.html?screen=home|cycle|declare|receipt|carnet|category|terms|group|verify[&lang=sw|ln|en]
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/api/api_client.dart';
import 'package:mchango/api/models.dart';
import 'package:mchango/auth/auth_repository.dart';
import 'package:mchango/l10n/l10n.dart';
import 'package:mchango/services.dart';
import 'package:mchango/storage/key_value_store.dart';
import 'package:mchango/ui/carnet/carnet_screen.dart';
import 'package:mchango/ui/cycles/cycle_screen.dart';
import 'package:mchango/sms/operator_sms.dart';
import 'package:mchango/sms/sms_inbox.dart';
import 'package:mchango/ui/cycles/declare_screen.dart';
import 'package:mchango/ui/cycles/to_verify_screen.dart';
import 'package:mchango/ui/groups/create_group_screen.dart';
import 'package:mchango/ui/groups/group_screen.dart';
import 'package:mchango/ui/home/main_shell.dart';
import 'package:mchango/ui/receipts/receipt_screen.dart';
import 'package:mchango/ui/theme.dart';
import 'package:mchango/ui/wide_frame.dart';

const _groupId = '11111111-1111-4111-8111-111111111111';
const _furaha = 'aaaaaaaa-0000-4000-8000-000000000001';
const _jean = 'aaaaaaaa-0000-4000-8000-000000000002';
const _neema = 'aaaaaaaa-0000-4000-8000-000000000003';
const _kabila = 'aaaaaaaa-0000-4000-8000-000000000004';

Map<String, Object?> _member(String id, String name, int turn, {String role = 'member'}) => {
  'membershipId': id,
  'userId': 'user-$id',
  'fullName': name,
  'phone': '+24399000000$turn',
  'role': role,
  'turnOrder': turn,
};

final _group = {
  'id': _groupId,
  'name': 'Kwetu Marché Mzee',
  'currency': 'CDF',
  'contributionAmountMinor': 20000,
  'frequency': 'weekly',
  'startDate': '2026-10-19',
  'status': 'active',
  'maxMembers': 10,
  'turnOrderMode': 'draw',
  'drawSeed': 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
  'myRole': 'member',
  'memberCount': 4,
  'members': [
    _member(_furaha, 'Mama Furaha', 1, role: 'president'),
    _member(_jean, 'Papa Jean', 2),
    _member(_neema, 'Mama Neema', 3),
    _member(_kabila, 'Papa Kabila', 4),
  ],
};

// Tontine en préparation : règlement à signer, ordre des tours tiré au sort
const _draftId = '22222222-2222-4222-8222-222222222222';
const _termsHash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
final _draftGroup = {
  ..._group,
  'id': _draftId,
  'name': 'Chorale Saint-Paul',
  'category': 'religion',
  'status': 'draft',
  'myRole': 'member',
  'members': [
    _member(_furaha, 'Mama Furaha', 1, role: 'president'),
    {..._member(_jean, 'Papa Jean', 2), 'userId': 'u-jean'},
    _member(_neema, 'Mama Neema', 3),
    _member(_kabila, 'Papa Kabila', 4),
  ],
  'terms': {
    'hash': _termsHash,
    'ready': true,
    'signedBy': [_furaha, _neema],
    'missing': [
      {'membershipId': _jean, 'fullName': 'Papa Jean'},
      {'membershipId': _kabila, 'fullName': 'Papa Kabila'},
    ],
    'allSigned': false,
  },
};

Map<String, Object?> _contribution(String id, String payer, String status, String tx) => {
  'id': id,
  'payerMembershipId': payer,
  'receiverMembershipId': _furaha,
  'witnessMembershipId': null,
  'amountMinor': 20000,
  'method': 'mpesa',
  'txReference': tx,
  'status': status,
  'isLate': false,
  'offlineId': 'o-$id',
  'declaredAt': '2026-10-21T09:00:00.000Z',
};

Map<String, Object?> _cycle(int n, String id, String name, String status, int confirmed) => {
  'cycleNumber': n,
  'dueDate': const ['2026-10-19', '2026-10-26', '2026-11-02'][n - 1],
  'status': status,
  'beneficiary': {'membershipId': id, 'fullName': name},
  'confirmedCount': confirmed,
  'declaredCount': confirmed,
  'expectedCount': 3,
};

final _routes = <String, Object>{
  '/groups': [
    _group,
    {..._group, 'id': 'g-2', 'name': 'Enseignants Kenya', 'currency': 'USD', 'contributionAmountMinor': 5000,
      'frequency': 'monthly', 'memberCount': 12, 'myRole': 'president'},
  ],
  '/groups/$_draftId': _draftGroup,
  '/groups/$_groupId': _group,
  '/groups/$_groupId/swaps': <Object>[],
  '/groups/$_groupId/cycles': {
    'myMembershipId': _jean,
    'cycles': [
      _cycle(1, _furaha, 'Mama Furaha', 'open', 1),
      _cycle(2, _jean, 'Papa Jean', 'upcoming', 0),
      _cycle(3, _neema, 'Mama Neema', 'upcoming', 0),
    ],
  },
  '/groups/$_groupId/payments-to-confirm': [
    {
      'contributionId': 'c-9', 'cycleNumber': 2, 'started': true, 'amountMinor': 20000, 'method': 'mpesa',
      'payer': {'membershipId': _neema, 'fullName': 'Mama Neema'},
      'receiver': {'membershipId': _jean, 'fullName': 'Papa Jean'},
      'txReference': 'AM2410219ZT4', 'status': 'declared', 'myAction': 'validate', 'waitingFor': <String>[],
    },
  ],
  for (final id in [_groupId, _draftId]) '/groups/$id/scores': {
    'tontine': {'score': 81, 'level': 'good'},
    'privateScores': false,
    'members': [
      {'membershipId': _furaha, 'score': 96, 'level': 'excellent'},
      {'membershipId': _jean, 'score': 62, 'level': 'fair'},
      {'membershipId': _neema, 'score': 35, 'level': 'low'},
      {'membershipId': _kabila, 'score': null, 'level': null},
    ],
    'mine': {'onTime': 5, 'late': 1, 'missed': 0, 'rejected': 0},
  },
  '/me/payments-to-verify': [
    {
      'kind': 'contribution', 'groupId': _groupId, 'groupName': 'Kwetu Marché Mzee', 'currency': 'CDF',
      'contributionId': 'c-7', 'cycleNumber': 1, 'started': true, 'amountMinor': 20000, 'method': 'mpesa',
      'payer': {'membershipId': _kabila, 'fullName': 'Papa Kabila'},
      'receiver': {'membershipId': _jean, 'fullName': 'Papa Jean'},
      'txReference': 'AM2410219ZT4', 'status': 'declared', 'myAction': 'confirm',
    },
    {
      'kind': 'contribution', 'groupId': _groupId, 'groupName': 'Kwetu Marché Mzee', 'currency': 'CDF',
      'contributionId': 'c-8', 'cycleNumber': 1, 'started': true, 'amountMinor': 20000, 'method': 'airtel',
      'payer': {'membershipId': _neema, 'fullName': 'Mama Neema'},
      'receiver': {'membershipId': _furaha, 'fullName': 'Mama Furaha'},
      'txReference': 'MP241021KX7Q', 'status': 'declared', 'myAction': 'validate',
    },
  ],
  '/pin-resets/pending': <Object>[],
  '/me/carnet': {
    'totals': [
      {'currency': 'CDF', 'paidMinor': 60000, 'receivedMinor': 0},
    ],
    'upcoming': [
      {'kind': 'pay', 'groupId': _groupId, 'groupName': 'Kwetu Marché Mzee', 'cycleNumber': 1, 'dueDate': '2026-10-26',
        'amountMinor': 20000, 'currency': 'CDF', 'counterpart': 'Mama Furaha', 'late': false},
      {'kind': 'receive', 'groupId': _groupId, 'groupName': 'Kwetu Marché Mzee', 'cycleNumber': 2, 'dueDate': '2026-11-02',
        'amountMinor': 60000, 'currency': 'CDF', 'counterpart': null, 'late': false},
    ],
    'groups': [
      {'groupId': _groupId, 'name': 'Kwetu Marché Mzee', 'status': 'active', 'currency': 'CDF', 'contributionAmountMinor': 20000,
        'frequency': 'weekly', 'myTurn': {'cycleNumber': 2, 'dueDate': '2026-11-02', 'status': 'upcoming'},
        'openTurn': {'cycleNumber': 1, 'confirmedCount': 1, 'expectedCount': 3},
        'paidCount': 3, 'paidMinor': 60000, 'receivedCount': 0, 'receivedMinor': 0, 'pendingCount': 0},
    ],
  },
  '/groups/$_groupId/cycles/1': {
    'myMembershipId': _jean,
    'cycleNumber': 1,
    'dueDate': '2026-10-26',
    'status': 'open',
    'beneficiaryMembershipId': _furaha,
    'payers': [
      {'membershipId': _jean, 'fullName': 'Papa Jean', 'status': 'expected', 'contribution': null, 'decisions': <Object>[]},
      {'membershipId': _neema, 'fullName': 'Mama Neema', 'status': 'confirmed',
        'contribution': _contribution('c-2', _neema, 'confirmed', 'MP241021KX7Q'),
        'decisions': [{'membershipId': _furaha, 'decision': 'confirm', 'note': null, 'at': '2026-10-21T10:00:00.000Z'}]},
      {'membershipId': _kabila, 'fullName': 'Papa Kabila', 'status': 'declared',
        'contribution': _contribution('c-3', _kabila, 'declared', 'AM2410219ZT4'), 'decisions': <Object>[]},
    ],
  },
  '/contributions/c-2/receipt': {
    'receiptNumber': 'MCH-00000042',
    'groupName': 'Kwetu Marché Mzee',
    'cycleNumber': 1,
    'currency': 'CDF',
    'amountMinor': 20000,
    'method': 'mpesa',
    'txReference': 'MP241021KX7Q',
    'isLate': false,
    'payer': {'fullName': 'Mama Neema'},
    'beneficiary': {'fullName': 'Mama Furaha'},
    'witness': null,
    'declaredAt': '2026-10-21T09:00:00.000Z',
    'confirmedAt': '2026-10-21T10:00:00.000Z',
    'audit': {'seq': 27, 'hash': '9f2c1a7be41d0c35a8e6f1b2d4c7a9e05b3f8d1c6a2e4b7f9c0d3e5a1b8c6d2f'},
    'qrPayload': 'https://mchango.cd/r/MCH-00000042?h=9f2c1a7be41d0c35',
  },
};

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('fr_FR');
  final params = Uri.base.queryParameters;
  Lang.instance.current = AppLanguage.fromCode(params['lang']);

  final client = MockClient((request) async {
    var body = _routes[request.url.path];
    if (request.url.path.endsWith('/cycles/1') && (params['screen'] == 'receiver' || params['screen'] == 'president')) {
      body = {
        ...body! as Map<String, Object?>,
        'myMembershipId': _furaha,
        if (params['screen'] == 'president') 'beneficiaryMembershipId': _neema,
      };
    }
    return http.Response.bytes(
      utf8.encode(jsonEncode(body ?? {'message': 'Exemple absent.'})),
      body == null ? 404 : 200,
      headers: {'content-type': 'application/json; charset=utf-8'},
    );
  });
  final store = MemoryKeyValueStore()..data.addAll({'full_name': 'Jean Kabeya', 'user_id': 'u-jean'});
  final services = AppServices(client: ApiClient('http://exemple', client: client), store: store, sms: _FakeInbox(params['sms']));
  await services.auth.load();
  services.auth.status = AuthStatus.signedIn;
  services.auth.fullName = 'Jean Kabeya';

  final Widget screen = switch (params['screen']) {
    'cycle' => CycleScreen(group: Group.fromJson(_group), cycleNumber: 1),
    // Le même tour, vu par celle qui reçoit, puis par la présidente quand une autre reçoit
    'receiver' || 'president' => CycleScreen(
      group: Group.fromJson({..._group, 'myRole': 'president'}),
      cycleNumber: 1,
    ),
    'receipt' => const ReceiptScreen(contributionId: 'c-2'),
    'carnet' => const CarnetScreen(),
    'category' => const CreateGroupScreen(),
    'verify' => const ToVerifyScreen(),
    'group' => const GroupScreen(groupId: _groupId),
    'terms' => const GroupScreen(groupId: _draftId),
    'declare' => DeclareScreen(
      group: Group.fromJson(_group),
      cycleNumber: 1,
      beneficiary: Group.fromJson(_group).members.first,
    ),
    _ => const MainShell(),
  };
  runApp(
    Services(
      services: services,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: buildTheme(),
        builder: (_, child) => WideFrame(child: child!),
        navigatorObservers: [MainShell.routes],
        home: screen,
      ),
    ),
  );
}

/// SMS inventés : `?sms=found` (paiement trouvé), `none`, `ask` (accord à demander).
class _FakeInbox extends SmsInbox {
  _FakeInbox(this.mode);

  final String? mode;

  @override
  Future<SmsAccess> access() async => switch (mode) {
    null => SmsAccess.unavailable,
    'ask' => SmsAccess.denied,
    _ => SmsAccess.granted,
  };

  @override
  Future<List<FoundSms>> recent({int days = 3}) async => [
    if (mode == 'found')
      for (final text in [
        'Vous avez envoye 20 000 CDF. ID: AB12CD34EF. Solde: 45 500 CDF',
        'Vous avez recu 20 000 CDF. ID: AM2410219ZT4. Solde: 65 500 CDF',
      ])
        FoundSms(sms: parseOperatorSms(text)!, method: 'mpesa', receivedAt: DateTime.now()),
  ];
}
