import 'dart:convert';

import 'package:daylist/planner.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqlite3/sqlite3.dart';

void main() {
  test(
    'Old backup, SQLite reload, snapshot, reschedule and end of month rollover',
    () {
      final db = sqlite3.openInMemory();
      addTearDown(db.close);
      final store = Store(db);
      final data = defaults();
      final at = DateTime(2027, 1, 31, 9).millisecondsSinceEpoch;
      final t = newTask('BMC', data['lists'][0]['id'])
        ..addAll({
          'times': [at - 60000, at],
          'cycle': 'month',
          'steps': [
            {'name': 'check', 'done': true},
          ],
        });
      data['tasks'].add(t);
      store.save(readBackup(jsonEncode(data)), at: at);
      expect(plan(data, at - 61000).length, 2);
      complete(data, t, at);
      store.save(data, at: at + 86400000);
      final current = store.load()!;
      expect(current['tasks'].length, 2);
      expect(day(due(current['tasks'][0])!), '2027-02-28');
      expect(current['tasks'][0]['steps'][0]['done'], false);
      expect(store.restore(store.days.first)['tasks'].length, 1);
      complete(current, current['tasks'][0], at);
      expect(day(due(current['tasks'][0])!), '2027-03-31');
      expect(() => readBackup('{}'), throwsFormatException);
    },
  );
  test('Workday recurrence skips weekends and preserves optional link', () {
    final data = defaults();
    final fri = DateTime(2026, 12, 18, 9).millisecondsSinceEpoch;
    final t = newTask('Weekly check', data['lists'][0]['id'])
      ..addAll({'times': [null, null, fri], 'cycle': 'workday', 'link': 'https://example.com'});
    data['tasks'].add(t);
    final parsed = readBackup(jsonEncode(data));
    expect(parsed['tasks'][0]['link'], 'https://example.com');
    complete(parsed, parsed['tasks'][0], fri);
    expect(parsed['tasks'].length, 2);
    expect(dt(due(parsed['tasks'][0])!).weekday, DateTime.monday);
  });
  test('Backup supports PM blocked, blockerNote and slips fields', () {
    final data = defaults();
    data['tasks'].add(newTask('Blocked item', data['lists'][0]['id'])..addAll({'blocked': true, 'blockerNote': 'Waiting vendor', 'slips': 3}));
    final parsed = readBackup(jsonEncode(data));
    expect(parsed['tasks'][0]['blocked'], true);
    expect(parsed['tasks'][0]['blockerNote'], 'Waiting vendor');
    expect(parsed['tasks'][0]['slips'], 3);
  });
}
