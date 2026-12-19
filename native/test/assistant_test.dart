import 'package:flutter_test/flutter_test.dart';
import 'package:daylist/remote.dart';
import 'package:daylist/planner.dart';

void main() {
  test('Speech and keyboard scheduling use local time', () {
    final t = newTask(
      '明天下午三點前請 Kevin 確認 BMC firmware 問題，早上九點先提醒我，中午再追蹤一次。',
      'work',
    );
    interpret(t, DateTime(2027, 1, 31, 20));
    expect(t['owner'], 'Kevin');
    expect(times(t).nonNulls.map((x) => dt(x).hour), [9, 12, 15]);
    expect(day(due(t)!), '2027-02-01');
  });
  test('Draft filters unexpected remote fields and duplicate dates', () {
    final draft = parseDraft({
      'title': 'Check logs',
      'owner': 'QA',
      'times': ['2099-01-01T09:00', '2099-01-01T09:00', 'invalid'],
      'done': true,
      'id': 'supplied',
    }, 'work');
    expect(draft['done'], false);
    expect(draft['id'], isNot('supplied'));
    expect(draft['times'].length, 1);
    expect(draft['waiting'], true);
  });
  test('Reject insecure external endpoints before transmission', () async {
    await expectLater(
      request('http://example.com/sync', 'GET', 'test'),
      throwsFormatException,
    );
  });
  test('Follow-up, snooze, nag and cancellation', () {
    final data = defaults(),
        t = newTask('A', 'work')
          ..addAll({
            'times': [10000],
            'nag': true,
            'later': 20000,
            'follow': 30000,
          });
    data['tasks'].add(t);
    expect(plan(data, 12000).map((a) => a.at), [20000, 30000, 610000]);
    t['ack'] = true;
    expect(plan(data, 12000).length, 2);
    t['done'] = true;
    expect(plan(data, 12000), isEmpty);
  });
}
