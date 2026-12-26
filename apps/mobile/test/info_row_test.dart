import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mchango/ui/common.dart';

void main() {
  testWidgets("reçu : le numéro de transaction n'est jamais coupé, même sur un petit téléphone", (tester) async {
    Future<double> heightOf(String value) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Center(
            child: SizedBox(width: 240, child: InfoRow('ID', value, oneLine: true)),
          ),
        ),
      );
      return tester.getSize(find.text(value)).height;
    }

    expect(await heightOf('CO261226.1034.T70563'), await heightOf('CO1'));
    expect(tester.takeException(), isNull);
  });
}
