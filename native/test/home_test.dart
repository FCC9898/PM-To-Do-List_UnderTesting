import 'package:daylist/main.dart';
import 'package:daylist/planner.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sqlite3/sqlite3.dart' show sqlite3;

void main() {
  for (final width in [390.0, 1120.0]) {
    testWidgets('Daylist task edit and completion $width', (tester) async {
      await tester.binding.setSurfaceSize(Size(width, 840));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final db = sqlite3.openInMemory();
      addTearDown(db.close);
      final store = Store(db);
      await tester.pumpWidget(Daylist(store: store, data: defaults()));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'BMC test');
      await tester.tap(find.text('加入'));
      await tester.pumpAndSettle();
      expect(find.text('新增待辦'), findsOneWidget);
      await tester.tap(find.text('儲存'));
      await tester.pumpAndSettle();
      expect(store.load()!['tasks'][0]['name'], 'BMC test');
      await tester.tap(find.byType(Checkbox).first);
      await tester.pumpAndSettle();
      expect(store.load()!['tasks'][0]['done'], isTrue);
    });
  }
}
