import 'dart:convert';

import 'package:sqlite3/sqlite3.dart';
import 'package:uuid/uuid.dart';

typedef RowData = Map<String, dynamic>;
String uid() => const Uuid().v4();
int now() => DateTime.now().millisecondsSinceEpoch;
DateTime dt(int ms) => DateTime.fromMillisecondsSinceEpoch(ms);
String day(int ms) => dt(ms).toIso8601String().substring(0, 10);
String stamp(int ms) => dt(ms).toString().substring(0, 16);
RowData copy(RowData obj) => jsonDecode(jsonEncode(obj));
List<RowData> rows(dynamic value) => (value as List? ?? []).cast<RowData>();
List<int?> times(RowData t) =>
    List<int?>.generate(3, (i) => i < t['times'].length ? t['times'][i] : null);
int? due(RowData t) => times(t).nonNulls.lastOrNull;
bool late(RowData t, int at) =>
    t['done'] != true &&
    [
      t['deadline'] as int? ?? due(t),
      t['follow'] as int?,
    ].nonNulls.any((x) => x <= at);
RowData defaults() => {
  'tasks': [],
  'lists': [
    for (final name in ['個人', '工作', '生活'])
      {'id': uid(), 'name': name, 'color': '#107867'},
  ],
  'templates': ['喝水', '運動', '買日用品'],
  'presets': [
    {'name': '會議', 'a': 60, 'b': 15},
    {'name': '交付', 'a': 1440, 'b': 120},
  ],
  'bundles': [
    {
      'name': '缺陷追蹤',
      'steps': ['重現問題', '確認負責人', '收集 Log', '根因分析', '確認修正', '回歸測試', '結案'],
    },
    {
      'name': '會議管理',
      'steps': ['準備議程', '確認與會者', '會議紀錄', '分派工作', '追蹤結果'],
    },
    {
      'name': '驗證計畫',
      'steps': ['測試配置', '確認覆蓋率', '驗證', '彙整結果'],
    },
  ],
};
RowData newTask(String name, String list) => {
  'id': uid(),
  'name': name,
  'list': list,
  'done': false,
  'created': now(),
  'times': [null, null, null],
  'steps': [],
  'history': [],
  'cycle': 'none',
};

RowData readBackup(String raw) {
  final RowData obj = jsonDecode(raw);
  void require(bool ok) {
    if (!ok) throw const FormatException('備份格式錯誤');
  }

  require(
    obj['tasks'] is List && obj['lists'] is List && obj['templates'] is List,
  );
  final data = defaults();
  for (final key in data.keys) {
    if (obj[key] != null) data[key] = obj[key];
  }
  final ids = <String>{};
  for (final l in rows(data['lists'])) {
    require(l['id'] is String && ids.add(l['id']) && l['name'] is String);
  }
  require(ids.isNotEmpty);
  final seen = <String>{};
  for (final t in rows(data['tasks'])) {
    require(
      ids.contains(t['list']) &&
          t['id'] is String &&
          seen.add(t['id']) &&
          t['name'] is String &&
          t['done'] is bool &&
          t['times'] is List &&
          t['times'].length <= 3,
    );
    int last = 0;
    for (final x in times(t).nonNulls) {
      require(x > last && x < 253402300800000);
      last = x;
    }
    for (final key in [
      'later',
      'follow',
      'completed',
      'created',
      'since',
      'deadline',
    ]) {
      if (t[key] != null) {
        require(t[key] is int && t[key] > 0 && t[key] < 253402300800000);
      }
    }
    for (final key in [
      'owner',
      'cycle',
      'origin',
      'source',
      'sender',
      'sourceId',
      'project',
      'nextStep',
      'priority',
      'status',
      'link',
      'blockerNote',
    ]) {
      require(t[key] == null || t[key] is String);
    }
    require(t['blocked'] == null || t['blocked'] is bool);
    require(
      t['slips'] == null ||
          t['slips'] is int && t['slips'] >= 0 && t['slips'] <= 999,
    );
    require(
      t['count'] == null ||
          t['count'] is int && t['count'] > 0 && t['count'] <= 3650,
    );
    require(
      t['anchor'] == null ||
          t['anchor'] is int && t['anchor'] >= 1 && t['anchor'] <= 31,
    );
    for (final s in rows(t['steps'])) {
      require(s['name'] is String && s['done'] is bool);
    }
    for (final h in rows(t['history'])) {
      require(h['note'] is String && h['at'] is int);
    }
  }
  require((data['templates'] as List).every((v) => v is String));
  for (final b in rows(data['bundles'])) {
    require(
      b['name'] is String &&
          b['steps'] is List &&
          b['steps'].every((v) => v is String),
    );
  }
  for (final p in rows(data['presets'])) {
    require(
      p['name'] is String &&
          p['a'] is int &&
          p['b'] is int &&
          p['a'] > p['b'] &&
          p['b'] > 0,
    );
  }
  return data;
}

class Store {
  final Database db;
  Store(this.db) {
    db.execute(
      'CREATE TABLE IF NOT EXISTS planner(id INTEGER PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS snapshots(day TEXT PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);',
    );
  }
  RowData? load() {
    final r = db.select('SELECT body FROM planner WHERE id=1');
    return r.isEmpty ? null : readBackup(r.first['body']);
  }

  List<String> get days => db
      .select('SELECT day FROM snapshots ORDER BY day DESC')
      .map((r) => r['day'] as String)
      .toList();
  RowData restore(String d) => readBackup(
    db.select('SELECT body FROM snapshots WHERE day=?', [d]).single['body'],
  );
  String? get(String k) =>
      db.select('SELECT v FROM settings WHERE k=?', [k]).firstOrNull?['v'];
  void put(String k, String v) =>
      db.execute('INSERT OR REPLACE INTO settings VALUES(?,?)', [k, v]);
  void save(RowData data, {int? at}) {
    final date = day(at ?? now()), raw = jsonEncode(data);
    db.execute('BEGIN IMMEDIATE');
    try {
      db.execute(
        'INSERT OR IGNORE INTO snapshots SELECT ?,body FROM planner WHERE id=1',
        [date],
      );
      db.execute('INSERT OR REPLACE INTO planner VALUES(1,?)', [raw]);
      db.execute('INSERT OR IGNORE INTO snapshots VALUES(?,?)', [date, raw]);
      db.execute(
        'DELETE FROM snapshots WHERE day NOT IN (SELECT day FROM snapshots ORDER BY day DESC LIMIT 14); COMMIT',
      );
    } catch (_) {
      db.execute('ROLLBACK');
      rethrow;
    }
  }
}

void complete(RowData data, RowData t, int at) {
  final tasks = data['tasks'] as List;
  if (t['done']) {
    if (tasks.any((x) => x['origin'] == t['id'])) throw StateError('請先移除下一期');
    t['done'] = false;
    t['completed'] = null;
    return;
  }
  final base = due(t);
  if (base != null && ['day', 'workday', 'week', 'month', 'custom'].contains(t['cycle'])) {
    final anchor = t['anchor'] ?? dt(base).day;
    var date = dt(base);
    do {
      if (t['cycle'] == 'month') {
        final end = DateTime(date.year, date.month + 2, 0).day;
        date = DateTime(
          date.year,
          date.month + 1,
          anchor > end ? end : anchor,
          date.hour,
          date.minute,
        );
      } else if (t['cycle'] == 'workday') {
        do {
          date = DateTime(
            date.year,
            date.month,
            date.day + 1,
            date.hour,
            date.minute,
          );
        } while (date.weekday == DateTime.saturday ||
            date.weekday == DateTime.sunday);
      } else {
        final int step = t['cycle'] == 'week'
            ? 7
            : t['cycle'] == 'custom'
            ? t['count'] ?? 1
            : 1;
        date = DateTime(
          date.year,
          date.month,
          date.day + step,
          date.hour,
          date.minute,
        );
      }
    } while (date.millisecondsSinceEpoch <= at);
    final child = copy(t)
      ..addAll({
        'origin': t['id'],
        'sourceId': null,
        'deadline': t['deadline'] == null
            ? null
            : date.millisecondsSinceEpoch + (t['deadline'] - base),
        'id': uid(),
        'anchor': anchor,
        'created': at,
        'history': [],
        'ack': false,
        'follow': null,
        'later': null,
        'since': t['waiting'] == true ? at : null,
        'times': [
          for (final x in times(t))
            x == null ? null : date.millisecondsSinceEpoch - (base - x),
        ],
      });
    for (final step in rows(child['steps'])) {
      step['done'] = false;
    }
    tasks.insert(0, child);
  }
  t.addAll({'done': true, 'completed': at, 'later': null});
}

typedef Alarm = ({int at, String task, String title, String label});
List<Alarm> plan(RowData data, int at, {int repeats = 1}) {
  final result = <Alarm>[];
  for (final t in rows(data['tasks'])) {
    if (t['done']) continue;
    final dates = <int?>[...times(t), t['later'], t['follow']];
    for (final (i, date) in dates.indexed) {
      if (date == null) continue;
      void add(int x, String label) =>
          result.add((at: x, task: t['id'], title: t['name'], label: label));
      if (date > at) add(date, ['準備', '跟進', '最後提醒', '延後提醒', '追蹤回覆'][i]);
      if (i < 3 && t['nag'] == true && t['ack'] != true && date == due(t)) {
        final first =
            date + ((at - date).clamp(0, 1 << 60) ~/ 600000 + 1) * 600000;
        for (int j = 0; j < repeats; j++) {
          add(first + j * 600000, '請確認');
        }
      }
    }
  }
  result.sort((a, b) => a.at.compareTo(b.at));
  return result;
}

void interpret(RowData task, DateTime current) {
  final String text = task['name'];
  final owner = RegExp(
    r'(?:請|找|@)\s*([A-Za-z][\w.-]*|[\u4e00-\u9fff]{2,4}(?=確認|回覆|處理|提供))',
  ).firstMatch(text)?[1];
  if (owner != null) {
    task.addAll({
      'owner': owner,
      'waiting': true,
      'since': current.millisecondsSinceEpoch,
    });
  }
  if (RegExp('緊急|優先|重要').hasMatch(text)) task['high'] = true;
  final offset = text.contains('後天')
      ? 2
      : text.contains('明天')
      ? 1
      : 0;
  final parsed = <int>{};
  final re = RegExp(
    r'(上午|早上|下午|中午|晚上)?\s*(十[一二]|[一二三四五六七八九十]|\d{1,2})(?:點|:|：)(半|\d{1,2})?',
  );
  for (final m in re.allMatches(
    text.replaceAll(RegExp('中午(?![0-9一二三四五六七八九十])'), '中午12點'),
  )) {
    var hour =
        int.tryParse(m[2]!) ??
        [
          '零',
          '一',
          '二',
          '三',
          '四',
          '五',
          '六',
          '七',
          '八',
          '九',
          '十',
          '十一',
          '十二',
        ].indexOf(m[2]!);
    if (['下午', '中午', '晚上'].contains(m[1]) && hour < 12) hour += 12;
    if (m[1] == '上午' && hour == 12) hour = 0;
    final minute = m[3] == '半' ? 30 : int.tryParse(m[3] ?? '') ?? 0;
    if (hour > 23 || minute > 59) continue;
    final date = DateTime(
      current.year,
      current.month,
      current.day + offset,
      hour,
      minute,
    );
    if (date.isAfter(current)) parsed.add(date.millisecondsSinceEpoch);
  }
  task['times'] = (parsed.toList()..sort()).take(3).toList();
  for (final e in {'每天': 'day', '每週': 'week', '每月': 'month'}.entries) {
    if (text.contains(e.key)) task['cycle'] = e.value;
  }
}
