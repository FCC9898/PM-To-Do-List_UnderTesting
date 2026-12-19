import 'dart:convert';
import 'dart:typed_data';

import 'package:csv/csv.dart' show Csv;
import 'package:excel/excel.dart' as x;

import 'planner.dart';

const instructions =
    '請閱讀這封 Outlook 郵件和歷史往來，排除已完成事項，每列一個行動項目，只輸出以下表格。期限使用 YYYY-MM-DD 或 YYYY-MM-DD HH:mm，優先度使用 High、Medium、Low，未知填 TBD，不得推測負責人及期限。\nProject | Action Item | Owner | Deadline | Priority | Status | Next Step';
const columns = [
  'Project',
  'Action Item',
  'Owner',
  'Deadline',
  'Priority',
  'Status',
  'Next Step',
];
const labels = ['專案', '行動項目', '負責人', '期限', '優先度', '狀態', '下一步'];
const keys = [
  'project',
  'name',
  'owner',
  'deadline',
  'priority',
  'status',
  'nextStep',
];
const synonyms = [
  'project|projectname|專案|專案名稱',
  'action|actionitem|actionitems|task|subject|title|行動項目|待辦|待辦事項|任務|任務名稱|行動事項|工作項目',
  'owner|assignee|assignedto|負責人|承辦人',
  'deadline|due|duedate|截止日期|截止日|期限|到期日',
  'priority|優先度|優先級|優先順序',
  'status|state|狀態|進度',
  'nextstep|nextsteps|下一步|後續行動',
];
String norm(dynamic x) =>
    (x ?? '').toString().trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');
String clean(dynamic x) =>
    ['tbd', 'n/a', '未定', '待定', '待確認', '-', '—'].contains(norm(x))
    ? ''
    : (x ?? '').toString().trim();
bool closed(RowData r) => [
  'done',
  'closed',
  'complete',
  'completed',
  '已完成',
  '已取消',
  '完成',
  '結案',
  'cancelled',
  'canceled',
].contains(norm(r['status']));
RowData? match(RowData r, List<RowData> tasks) {
  final name = norm(r['name']), project = norm(r['project']);
  return tasks.where((t) {
    final other = norm(t['project']);
    return name == norm(t['name']) &&
        (project.isEmpty || other.isEmpty || project == other);
  }).firstOrNull;
}

int? deadlineMs(String s) {
  final raw = clean(s).replaceAll('/', '-').replaceAll('T', ' ');
  if (raw.isEmpty) return null;
  final m = RegExp(r'^(\d{4})-(\d{1,2})-(\d{1,2})(?: (\d{1,2}):(\d\d))?$')
      .firstMatch(raw);
  if (m == null) return -1;
  final value =
      "${m[1]}-${m[2]!.padLeft(2, '0')}-${m[3]!.padLeft(2, '0')} ${(m[4] ?? '17').padLeft(2, '0')}:${m[5] ?? '00'}";
  final date = DateTime.tryParse(value)?.millisecondsSinceEpoch;
  return date != null && date > 0 && stamp(date) == value ? date : -1;
}

List<RowData> textRows(String text) {
  if (text.length > 1000000) throw const FormatException('文字過長');
  final lines = const LineSplitter().convert(text);
  if (!text.contains('\t') && lines.where((l) => l.contains('|')).length >= 2) {
    return tableRows(
      lines
          .where((l) => l.contains('|'))
          .map(
            (l) => l
                .trim()
                .replaceAll(RegExp(r'^\||\|$'), '')
                .replaceAll('**', '')
                .split('|'),
          )
          .toList(),
    );
  }
  return tableRows(
    Csv(
      fieldDelimiter: text.contains('\t') ? '\t' : ',',
      autoDetect: false,
    ).decode(text),
  );
}

List<RowData> tableRows(List<List<dynamic>> matrix) {
  List<int>? map;
  final out = <RowData>[];
  for (final line in matrix) {
    final cols = line
        .map(
          (v) => synonyms.indexWhere(
            (k) => k
                .split('|')
                .contains(norm(v).replaceAll(RegExp(r'[\s_*.-]'), '')),
          ),
        )
        .toList();
    if (cols.contains(1) &&
        (map == null || cols.where((i) => i >= 0).length > 1)) {
      map = cols;
      continue;
    }
    if (map == null) continue;
    final row = <String, dynamic>{for (final k in keys) k: ''};
    for (int i = 0; i < map.length && i < line.length; i++) {
      if (map[i] >= 0) row[keys[map[i]]] = clean(line[i]);
    }
    if (row['name'] == '' || RegExp(r'^:?-{2,}:?$').hasMatch(row['name'])) {
      continue;
    }
    out.add(row);
  }
  if (out.isEmpty || out.length > 500) {
    throw const FormatException('請保留 Action Item 標題，單批限 1–500 項');
  }
  return out;
}

List<RowData> fileRows(String name, Uint8List bytes) {
  if (bytes.length > 10485760) throw const FormatException('單檔限 10 MB');
  final ext = name.split('.').last.toLowerCase();
  if (['csv', 'txt', 'tsv'].contains(ext)) return textRows(utf8.decode(bytes));
  if (ext != 'xlsx') throw const FormatException('請選擇 Excel、CSV 或 TSV');
  final sheet = x.Excel.decodeBytes(bytes).tables.values.first;
  if (sheet.maxRows > 1000 || sheet.maxColumns > 128) {
    throw const FormatException('請先縮小工作表');
  }
  return tableRows(
    sheet.rows
        .map(
          (line) => line.map((cell) {
            final value = cell?.value;
            if (value is x.DateCellValue) {
              return value.toString().substring(0, 10);
            }
            if (value is x.DateTimeCellValue) {
              return value.toString().substring(0, 16);
            }
            return value?.toString() ?? '';
          }).toList(),
        )
        .toList(),
  );
}

Uint8List exportRows(List<RowData> tasks) {
  final book = x.Excel.createExcel(), sheet = book.tables.values.first;
  sheet.appendRow(columns.map(x.TextCellValue.new).toList());
  for (final t in tasks) {
    final int? end = t['deadline'] ?? due(t);
    final values = [
      t['project'],
      t['name'],
      t['owner'],
      if (end != null) stamp(end) else '',
      t['high'] == true ? 'High' : t['priority'],
      t['done']
          ? 'Completed'
          : t['waiting'] == true
          ? 'Waiting'
          : t['status'] ?? 'Open',
      t['nextStep'],
    ];
    sheet.appendRow(
      values.map((v) => x.TextCellValue((v ?? '').toString())).toList(),
    );
  }
  return Uint8List.fromList(book.encode()!);
}

List<RowData> mergeRows(
  List<RowData> incoming,
  List<RowData> tasks,
  String list,
  List<int> offsets,
) {
  final output = <RowData>[], ids = <String>{};
  for (final r in incoming.where((r) => r['pick'] == true)) {
    final old = match(r, tasks);
    final end = deadlineMs(r['deadline']);
    if (end == -1 ||
        closed(r) ||
        old?['done'] == true ||
        match(r, output) != null ||
        old != null && old['id'] != r['update']) {
      throw const FormatException('請排除重複、已完成或日期錯誤的項目');
    }
    for (final (i, k) in keys.indexed) {
      if (clean(r[k]).length > [120, 100, 50, 32, 24, 80, 1000][i]) {
        throw FormatException('${labels[i]}欄位過長');
      }
    }
    if (clean(r['name']).isEmpty) throw const FormatException('請輸入行動項目');
    final t = old == null ? newTask(r['name'], list) : copy(old);
    for (final k in keys) {
      if (k != 'deadline' && clean(r[k]).isNotEmpty) t[k] = clean(r[k]);
    }
    t['source'] = 'Copilot / Office';
    if (clean(r['priority']).isNotEmpty) {
      t['high'] = ['high', '高', 'p1', '緊急'].contains(norm(r['priority']));
    }
    if (clean(r['status']).isNotEmpty) {
      t['waiting'] =
          clean(t['owner']).isNotEmpty &&
          ['waiting', 'pending', '待回覆', '等待回覆'].contains(norm(r['status']));
      if (t['waiting']) {
        t['since'] ??= now();
      } else {
        t['since'] = null;
        t['follow'] = null;
      }
    }
    if (end != null) {
      t['deadline'] = end;
      if (offsets.isNotEmpty) {
        final dates = <int?>[null, null, null];
        for (final (i, m) in offsets.indexed) {
          final d = end - m * 60000;
          if (d > now()) dates[3 - offsets.length + i] = d;
        }
        t['times'] = dates;
        t['ack'] = false;
        if (dates.nonNulls.isEmpty) t['nag'] = false;
      }
    }
    if (!ids.add(t['id'])) throw const FormatException('同一筆待辦只能更新一次');
    output.add(t);
  }
  if (output.isEmpty) throw const FormatException('請勾選待辦');
  return [...output, ...tasks.where((t) => !ids.contains(t['id']))];
}
