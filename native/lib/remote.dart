import 'dart:io';
import 'dart:convert';

import 'planner.dart';

Future<RowData> request(
  String endpoint,
  String method,
  String token, {
  String? user,
  RowData? body,
}) async {
  final uri = Uri.parse(endpoint);
  if (!uri.hasAuthority ||
      uri.userInfo.isNotEmpty ||
      uri.fragment.isNotEmpty ||
      uri.hasQuery ||
      !(uri.scheme == 'https' ||
          (uri.scheme == 'http' &&
              ['127.0.0.1', 'localhost', '::1'].contains(uri.host)))) {
    throw const FormatException('請輸入 HTTPS 網址或本機回環位址');
  }
  final http = HttpClient()..connectionTimeout = const Duration(seconds: 8);
  try {
    final req = await http.openUrl(method, uri);
    req.followRedirects = false;
    if (token.isNotEmpty) req.headers.set('Authorization', 'Bearer $token');
    if (user != null) req.headers.set('X-Daylist-User', user);
    if (body != null) {
      req.headers.contentType = ContentType.json;
      req.add(utf8.encode(jsonEncode(body)));
    }
    final res = await req.close().timeout(const Duration(seconds: 45));
    if (res.statusCode == 409) throw StateError('遠端版本已變更。請先備份本機，再下載比對。');
    if (res.statusCode != 200) {
      throw StateError('伺服器回應 ${res.statusCode}，請檢查網址及憑證。');
    }
    final buffer = StringBuffer();
    await for (final chunk
        in res.transform(utf8.decoder).timeout(const Duration(seconds: 15))) {
      buffer.write(chunk);
      if (buffer.length > 4100000) throw const FormatException('回應過大');
    }
    return jsonDecode(buffer.toString());
  } finally {
    http.close(force: true);
  }
}

RowData parseDraft(RowData obj, String list) {
  final title = obj['title'];
  if (title is! String || title.trim().isEmpty || title.length > 100) {
    throw const FormatException('草稿標題有誤');
  }
  final result = newTask(title, list);
  final owner = obj['owner'];
  if (owner is String && owner.isNotEmpty && owner.length <= 50) {
    result['owner'] = owner;
    result['waiting'] = true;
  }
  if (obj['high'] == true) result['high'] = true;
  final dates = <int>{};
  for (final s in (obj['times'] as List? ?? [])) {
    final d = DateTime.tryParse(s.toString());
    if (d != null && d.isAfter(DateTime.now()) && d.year <= 9999) {
      dates.add(d.millisecondsSinceEpoch);
    }
  }
  result['times'] = (dates.toList()..sort()).take(3).toList();
  return result;
}

Future<RowData> suggest(
  String url,
  String token,
  String model,
  String input,
  String list,
) async {
  final response = await request(
    url,
    'POST',
    token,
    body: {
      'model': model,
      'messages': [
        {
          'role': 'system',
          'content':
              'Turn a task into JSON only: {"title":"task in original language","owner":"","times":[],"high":false}. Use 0 to 3 ISO 8601 times. Do not invent times or owners. Local time ${DateTime.now().toIso8601String()}.',
        },
        {'role': 'user', 'content': input},
      ],
    },
  );
  return parseDraft(
    jsonDecode(response['choices'][0]['message']['content']),
    list,
  );
}
