import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:mchango/services.dart';
import 'package:mchango/storage/key_value_store.dart';
import 'package:mchango/ui/groups/join_group_screen.dart';
import 'package:mchango/util/format.dart';

import 'fake_backend.dart';

void main() {
  setUpAll(() => initializeDateFormatting('fr_FR'));

  testWidgets("avant de rejoindre : combien je recevrai, et entre quelles dates", (tester) async {
    tester.view.physicalSize = const Size(1080, 2600);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);

    final backend = FakeBackend()
      ..on('POST', '/groups/preview', (_, _) => {
        'name': 'Kwetu',
        'currency': 'CDF',
        'contributionAmountMinor': 20000,
        'frequency': 'weekly',
        'startDate': '2026-11-02',
        'memberCount': 2,
        'maxMembers': 5,
        'presidentName': 'Mama Furaha',
        'presidentFeeBps': 500,
        'firstDueDate': '2026-11-02',
        'lastDueDate': '2026-11-30',
      });
    final services = backend.services(MemoryKeyValueStore());
    await tester.pumpWidget(Services(services: services, child: const MaterialApp(home: JoinGroupScreen())));

    await tester.enterText(find.byKey(const Key('invite_code')), 'K7MP-Q2XW');
    await tester.tap(find.text('Voir la tontine'));
    await tester.pumpAndSettle();

    expect(find.text('Vous recevrez (5 membres)'), findsOneWidget);
    // 4 cotisations de 20 000 FC, moins 5 % pour le président
    expect(find.text(formatAmount(76000, 'CDF')), findsOneWidget);
    expect(
      find.text('Entre le ${formatDate('2026-11-02')} et le ${formatDate('2026-11-30')}, selon votre tour'),
      findsOneWidget,
    );
  });
}
