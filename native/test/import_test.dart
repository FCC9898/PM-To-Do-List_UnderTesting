import 'package:daylist/main.dart';
import 'package:daylist/planner.dart';
import 'package:daylist/importer.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:sqlite3/sqlite3.dart' show sqlite3;

const sample =
    'Project | Action Item | Owner | Deadline | Priority | Status | Next Step\n---|---|---|---|---|---|---\nA|Test BMC|Kevin|2099-02-05|High|Waiting|Check logs\nA|Closed|TBD|TBD|Low|Done|TBD';
void main() {
  test(
    'Preview clipboard, skip closed, update history and Excel round trip',
    () {
      final input = textRows(sample);
      expect(input.length, 2);
      expect(closed(input.last), true);
      expect(deadlineMs('2099-02-31'), -1);
      expect(textRows('待辦事項\t負責人\n追蹤\t小林').first['name'], '追蹤');
      input.first['pick'] = true;
      final result = mergeRows(input, [], 'work', [60, 15, 0]);
      final task = result.first;
      expect(task['owner'], 'Kevin');
      expect(times(task).nonNulls.length, 3);
      task['history'] = [
        {'at': 1000, 'note': 'existing'},
      ];
      expect(() => mergeRows(input, result, 'work', []), throwsFormatException);
      input.first['update'] = task['id'];
      input.first['owner'] = 'May';
      final updated = mergeRows(input, result, 'work', []);
      expect(updated.first['owner'], 'May');
      expect(updated.first['history'], task['history']);
      final roundTrip = fileRows('data.xlsx', exportRows(updated));
      expect(roundTrip.first['owner'], 'May');
      expect(deadlineMs(roundTrip.first['deadline']), task['deadline']);
    },
  );
  testWidgets(
    'Company mode hides network services, preview saves only on confirmation',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(1120, 900);
      addTearDown(tester.view.reset);
      final db = sqlite3.openInMemory();
      addTearDown(db.close);
      final store = Store(db);
      await tester.pumpWidget(Daylist(store: store, data: defaults()));
      await tester.pumpAndSettle();
      if (find.byIcon(Icons.menu).evaluate().isNotEmpty) {
        await tester.tap(find.byIcon(Icons.menu));
        await tester.pumpAndSettle();
      }
      expect(find.text('AI 待辦草稿'), findsNothing);
      await tester.tap(find.text('Copilot 匯入'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, sample);
      await tester.tap(find.text('預覽匯入'));
      await tester.pumpAndSettle();
      expect(store.load(), isNull);
      await tester.tap(find.textContaining('批次建立待辦'));
      await tester.pumpAndSettle();
      expect(store.load()!['tasks'].length, 1);
    },
  );
}
