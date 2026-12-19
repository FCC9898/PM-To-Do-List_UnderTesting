import 'dart:convert';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:file_picker/file_picker.dart';
import 'package:desktop_drop/desktop_drop.dart';
import 'package:path_provider/path_provider.dart';
import 'package:sqlite3/sqlite3.dart' show sqlite3;
import 'package:hotkey_manager/hotkey_manager.dart';
import 'package:speech_to_text/speech_to_text.dart';

import 'planner.dart';
import 'importer.dart';

import 'remote.dart';
import 'platform.dart';
part 'editor.dart';
part 'import_page.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    final dir = await getApplicationSupportDirectory();
    await dir.create(recursive: true);
    final store = Store(sqlite3.open('${dir.path}/planner.sqlite'));
    final saved = store.load();
    final data = saved ?? defaults();
    if (saved == null) store.save(data);
    runApp(Daylist(store: store, data: data));
  } catch (e) {
    runApp(
      MaterialApp(
        home: Scaffold(body: Center(child: Text('無法開啟資料庫，請保留原檔。\n$e'))),
      ),
    );
  }
}

const teal = Color(0xff107867);

class Daylist extends StatelessWidget {
  final Store store;
  final RowData data;
  const Daylist({super.key, required this.store, required this.data});
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: '日序 Daylist',
    theme: ThemeData(
      colorSchemeSeed: teal,
      scaffoldBackgroundColor: const Color(0xfff8faf8),
    ),
    darkTheme: ThemeData(colorSchemeSeed: teal, brightness: Brightness.dark),
    locale: const Locale('zh', 'TW'),
    supportedLocales: const [Locale('zh', 'TW'), Locale('en')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    home: Home(store: store, data: data),
  );
}

class Home extends StatefulWidget {
  final Store store;
  final RowData data;
  const Home({super.key, required this.store, required this.data});
  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> with WidgetsBindingObserver {
  late RowData data = widget.data;
  Store get db => widget.store;
  List<RowData> get tasks => rows(data['tasks']);
  List<RowData> get lists => rows(data['lists']);
  final text = TextEditingController(),
      focus = FocusNode(),
      alarms = Reminders();
  final speech = SpeechToText();
  Desktop? desktop;
  String view = '全部待辦', query = '';
  bool listening = false, ready = false;
  late bool company = db.get('company') != '0';
  bool busyImport = false;
  bool shortcut(KeyEvent event) {
    if (event is KeyDownEvent &&
        event.logicalKey == LogicalKeyboardKey.keyV &&
        HardwareKeyboard.instance.isControlPressed &&
        HardwareKeyboard.instance.isShiftPressed &&
        ModalRoute.of(context)?.isCurrent == true) {
      importTasks(clipboard: true);
      return true;
    }
    return false;
  }

  Future<void> importTasks({bool clipboard = false}) async {
    if (busyImport) return;
    busyImport = true;
    try {
      final result = await Navigator.push<List<RowData>>(
        context,
        MaterialPageRoute(
          builder: (_) => ImportPage(data, company, clipboard: clipboard),
        ),
      );
      if (result != null && mounted) {
        final next = {...data, 'tasks': result};
        db.save(next);
        data = next;
        view = '全部待辦';
        query = '';
        setState(() {});
        sync();
        info('已完成批次匯入');
      }
    } catch (e) {
      info('無法匯入：$e');
    } finally {
      busyImport = false;
    }
  }

  late bool enabled = db.get('alerts') == '1', audio = db.get('sound') != '0';
  final pages = {
    '全部待辦': Icons.inbox_outlined,
    '今天': Icons.wb_sunny_outlined,
    '已逾期': Icons.alarm,
    '等待回覆': Icons.schedule,
    '重要事項': Icons.star_outline,
    '已完成': Icons.task_alt,
  };
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    HardwareKeyboard.instance.addHandler(shortcut);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (Platform.isWindows || Platform.isIOS) setup();
    });
  }

  @override
  void dispose() {
    HardwareKeyboard.instance.removeHandler(shortcut);
    WidgetsBinding.instance.removeObserver(this);
    text.dispose();
    focus.dispose();
    alarms.timer?.cancel();
    if (Platform.isWindows) hotKeyManager.unregisterAll();
    db.db.close();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        (Platform.isIOS || Platform.isWindows) &&
        ready) {
      sync();
    }
  }

  void info(String message) {
    if (mounted) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Future<void> setup() async {
    if (Platform.isWindows) {
      try {
        desktop = Desktop(() => focus.requestFocus());
        await desktop!.setup();
      } catch (e) {
        info('系統匣或快捷鍵無法使用：$e');
      }
    }
    try {
      await alarms.init((id) {
        desktop?.activate('open');
        final t = tasks.where((t) => t['id'] == id && !t['done']).firstOrNull;
        if (t != null && mounted) actions(t);
      });
      ready = true;
      await sync();
    } catch (e) {
      info('通知服務啟動失敗：$e');
    }
  }

  Future<void> sync() async {
    if (!ready) return;
    try {
      if (desktop != null) {
        desktop?.tray?.setTooltip(
          '日序 · ${tasks.where((t) => !t['done']).length} 項待辦',
        );
      }
    } catch (_) {}
    try {
      final extra = await alarms.schedule(data, enabled, audio);
      if (extra > 0) info('尚有 $extra 個提醒待排程，請稍後再次開啟日序。');
    } catch (e) {
      info('本機資料已儲存，通知排程失敗：$e');
    }
  }

  void save() {
    try {
      db.save(data);
    } catch (e) {
      try {
        final reloaded = db.load();
        if (reloaded != null) data = reloaded;
      } catch (_) {}
      info('無法儲存：$e');
    }
    setState(() {});
    sync();
  }

  bool matches(RowData t, String key) {
    if (key == '已完成') return t['done'];
    if (t['done']) return false;
    return switch (key) {
      '全部待辦' => true,
      '今天' => [
        ...times(t),
        t['follow'] as int?,
        t['later'] as int?,
      ].nonNulls.any((x) => day(x) == day(now())),
      '已逾期' => late(t, now()),
      '等待回覆' => t['waiting'] == true,
      '重要事項' => t['high'] == true,
      _ => t['list'] == key,
    };
  }

  void finish(RowData t) {
    try {
      complete(data, t, now());
      save();
    } catch (e) {
      info(e.toString());
    }
  }

  Future<void> calendar() async {
    final date = await showDatePicker(
      context: context,
      initialDate: DateTime.now(),
      firstDate: DateTime(2000),
      lastDate: DateTime(2200),
    );
    if (date == null || !mounted) return;
    final key = day(date.millisecondsSinceEpoch);
    final active = tasks
        .where(
          (t) =>
              !t['done'] &&
              [
                ...times(t),
                t['follow'] as int?,
                t['later'] as int?,
              ].nonNulls.any((x) => day(x) == key),
        )
        .toList();
    final selected = await showDialog<RowData>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('$key · 提醒'),
        content: SizedBox(
          width: 420,
          child: ListView(
            shrinkWrap: true,
            children: [
              if (active.isEmpty) const Text('此日尚無提醒'),
              for (final t in active)
                ListTile(
                  title: Text(t['name']),
                  subtitle: Text(
                    [...times(t), t['follow'] as int?, t['later'] as int?]
                        .nonNulls
                        .where((x) => day(x) == key)
                        .map((x) => stamp(x).substring(11))
                        .join(' · '),
                  ),
                  onTap: () => Navigator.pop(c, t),
                ),
            ],
          ),
        ),
      ),
    );
    if (selected != null && mounted) edit(task: selected);
  }

  Future<void> remote(bool ai) async {
    if (company) return info('公司模式已停用外部 AI 與同步');
    final kind = ai ? 'model' : 'sync';
    final url = TextEditingController(text: db.get('$kind-url') ?? '');
    final name = TextEditingController(text: db.get('$kind-name') ?? '');
    final secret = TextEditingController();
    final prompt = TextEditingController(text: text.text);
    try {
      final action = await showDialog<String>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(ai ? 'AI 待辦草稿' : '跨裝置同步'),
          content: SizedBox(
            width: 420,
            child: ListView(
              shrinkWrap: true,
              children: [
                Text(
                  ai
                      ? '只會把下方文字和本機時間送至你指定的模型。請確認服務可信，並在儲存前核對草稿。'
                      : '使用自架日序伺服器。上傳會送出完整清單、追蹤紀錄和範本，下載會取代本機資料。請先備份。',
                ),
                TextField(
                  controller: url,
                  decoration: InputDecoration(
                    labelText: ai ? '完整 chat/completions 網址' : '日序伺服器網址（含 /sync）',
                  ),
                ),
                TextField(
                  controller: name,
                  decoration: InputDecoration(labelText: ai ? '模型名稱' : '帳號'),
                ),
                TextField(
                  controller: secret,
                  obscureText: true,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(labelText: '存取金鑰（不儲存）'),
                ),
                if (ai)
                  TextField(
                    controller: prompt,
                    maxLines: 3,
                    maxLength: 500,
                    decoration: const InputDecoration(labelText: '要解析的待辦文字'),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c),
              child: const Text('取消'),
            ),
            if (!ai)
              TextButton(
                onPressed: () => Navigator.pop(c, 'GET'),
                child: const Text('下載'),
              ),
            FilledButton(
              onPressed: () => Navigator.pop(c, ai ? 'POST' : 'PUT'),
              child: Text(ai ? '送出並解析' : '上傳'),
            ),
          ],
        ),
      );
      if (action == null || !mounted) return;
      final endpoint = url.text.trim(),
          user = name.text.trim(),
          token = secret.text.trim(),
          promptText = prompt.text;
      secret.clear();
      if (endpoint.isEmpty ||
          user.isEmpty ||
          (!ai && token.length < 32) ||
          ai && promptText.trim().isEmpty) {
        info('請完整填寫資料');
        return;
      }
      final key = 'revision:$endpoint:$user';
      try {
        if (ai) {
          final draft = await suggest(
            endpoint,
            token,
            user,
            promptText,
            lists.first['id'],
          );
          if (!mounted) return;
          db.put('model-url', endpoint);
          db.put('model-name', user);
          await edit(draft: draft);
        } else {
          final response = await request(
            endpoint,
            action,
            token,
            user: user,
            body: action == 'PUT'
                ? {'revision': db.get(key) ?? '', 'data': data}
                : null,
          );
          if (!mounted) return;
          final revision = response['revision'];
          if (revision is! String) throw const FormatException('非日序同步服務');
          if (action == 'GET') {
            if (response['data'] == null) {
              info('尚無遠端資料');
              return;
            }
            final restored = readBackup(jsonEncode(response['data']));
            if (!await confirm('以遠端的 ${restored['tasks'].length} 項待辦取代本機內容？')) {
              return;
            }
            db.save(restored);
            data = restored;
            view = '全部待辦';
            setState(() {});
            sync();
          }
          db.put(key, revision);
          db.put('sync-url', endpoint);
          db.put('sync-name', user);
          info(action == 'GET' ? '已下載並更新本機清單' : '已上傳目前清單');
        }
      } on StateError catch (e) {
        info(e.message);
      } catch (_) {
        info('操作失敗，請確認連線、網址、授權和回應格式');
      }
    } finally {
      url.dispose();
      name.dispose();
      secret.dispose();
      prompt.dispose();
    }
  }

  Future<void> edit({
    RowData? draft,
    RowData? task,
    String? name,
    RowData? bundle,
  }) async {
    final t =
        draft ??
        (task != null
            ? copy(task)
            : newTask(
                name ?? bundle?['name'] ?? text.text.trim(),
                pages.containsKey(view) ? lists.first['id'] : view,
              ));
    if (task == null && bundle == null && draft == null) {
      interpret(t, DateTime.now());
    }
    if (bundle != null) {
      t['steps'] = [
        for (final s in bundle['steps']) {'name': s, 'done': false},
      ];
    }
    final result = await Navigator.push<String>(
      context,
      MaterialPageRoute(builder: (_) => Editor(t, data, task != null)),
    );
    if (result == null || !mounted) return;
    if (result == 'delete') {
      data['tasks'].remove(task);
    } else if (task == null) {
      data['tasks'].insert(0, t);
      text.clear();
      query = '';
      if (!matches(t, view)) view = '全部待辦';
    } else {
      task
        ..clear()
        ..addAll(t);
    }
    save();
  }

  Future<void> actions(RowData t) async {
    final n = await showModalBottomSheet<int>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            ListTile(
              title: Text(t['name']),
              subtitle: const Text('延後不會改動原本的三階段時間'),
            ),
            for (final e in {
              0: '完成',
              5: '5 分鐘後',
              30: '30 分鐘後',
              1440: '明天此時',
              -1: '停止追提醒',
            }.entries)
              ListTile(
                title: Text(e.value),
                onTap: () => Navigator.pop(ctx, e.key),
              ),
          ],
        ),
      ),
    );
    if (n == null) return;
    if (n == 0) {
      finish(t);
      return;
    }
    t['ack'] = true;
    t['later'] = n > 0 ? now() + n * 60000 : null;
    save();
  }

  Future<void> listen() async {
    if (company) return info('公司模式已停用語音服務');
    if (listening) {
      await speech.stop();
      setState(() => listening = false);
      return;
    }
    try {
      final ok = await speech.initialize(
        onError: (_) {
          if (mounted) setState(() => listening = false);
          info('可改用鍵盤聽寫');
        },
        onStatus: (s) {
          if (mounted) setState(() => listening = s == 'listening');
        },
      );
      if (ok) {
        final prefix = text.text;
        await speech.listen(
          listenOptions: SpeechListenOptions(localeId: 'zh_TW'),
          onResult: (r) {
            text.text = prefix + r.recognizedWords;
          },
        );
        return;
      }
    } catch (_) {}
    focus.requestFocus();
    info(Platform.isWindows ? '請按 Windows + H 聽寫' : '請使用鍵盤麥克風聽寫');
  }

  Future<bool> confirm(String msg) async =>
      await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(msg),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c),
              child: const Text('取消'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('確認'),
            ),
          ],
        ),
      ) ??
      false;
  Future<void> transfer(String action) async {
    try {
      if (action == 'export') {
        await FilePicker.saveFile(
          fileName: 'Daylist-${day(now())}.json',
          bytes: Uint8List.fromList(utf8.encode(jsonEncode(data))),
          mimeType: 'application/json',
        );
        return;
      }
      RowData backup;
      if (action == 'import') {
        final files = await FilePicker.pickFiles(
          type: FileType.custom,
          allowedExtensions: ['json'],
        );
        if (files.isEmpty) return;
        backup = readBackup(utf8.decode(await files.first.readAsBytes()));
      } else {
        backup = db.restore(action);
      }
      if (await confirm('用備份的 ${backup['tasks'].length} 項待辦取代目前清單？')) {
        data = backup;
        view = '全部待辦';
        save();
      }
    } catch (e) {
      info('備份處理失敗：$e');
    }
  }

  Future<void> settings() async {
    bool auto = desktop?.login?.isEnabled ?? false;
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (c) => StatefulBuilder(
        builder: (ctx, rebuild) => AlertDialog(
          title: const Text('通知與備份'),
          content: SizedBox(
            width: 420,
            child: ListView(
              shrinkWrap: true,
              children: [
                SwitchListTile(
                  title: const Text('公司模式'),
                  subtitle: const Text('停用外部 AI、語音與伺服器同步，保留離線通知。'),
                  value: company,
                  onChanged: (v) {
                    if (v && listening) speech.cancel();
                    db.put('company', v ? '1' : '0');
                    setState(() => company = v);
                    rebuild(() {});
                  },
                ),
                SwitchListTile(
                  title: const Text('本機通知'),
                  value: enabled,
                  onChanged: (v) async {
                    if (v && (!ready || !await alarms.grant())) {
                      info('請在系統設定允許日序通知');
                      return;
                    }
                    enabled = v;
                    db.put('alerts', v ? '1' : '0');
                    if (ctx.mounted) rebuild(() {});
                    sync();
                  },
                ),
                SwitchListTile(
                  title: const Text('通知音效'),
                  value: audio,
                  onChanged: (v) {
                    audio = v;
                    db.put('sound', v ? '1' : '0');
                    rebuild(() {});
                    sync();
                  },
                ),
                if (Platform.isWindows)
                  SwitchListTile(
                    title: const Text('登入後啟動'),
                    value: auto,
                    onChanged: (v) async {
                      if (v) {
                        desktop?.login?.enable();
                      } else {
                        desktop?.login?.disable();
                      }
                      auto = desktop?.login?.isEnabled ?? false;
                      if (ctx.mounted) rebuild(() {});
                    },
                  ),
                if (enabled)
                  TextButton(onPressed: alarms.test, child: const Text('測試通知')),
                if (Platform.isIOS)
                  const Text('最多預排最近 64 次通知。持續提醒先排 4 次，重新開啟後補排。'),
                const Divider(),
                ListTile(
                  title: const Text('匯入 V1.4 或日序 JSON'),
                  onTap: () {
                    Navigator.pop(c);
                    transfer('import');
                  },
                ),
                ListTile(
                  title: const Text('匯出 JSON 備份'),
                  onTap: () {
                    Navigator.pop(c);
                    transfer('export');
                  },
                ),
                ExpansionTile(
                  title: const Text('還原每日快照'),
                  children: [
                    for (final d in db.days)
                      ListTile(
                        title: Text(d),
                        onTap: () {
                          Navigator.pop(c);
                          transfer(d);
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c),
              child: const Text('關閉'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> manage(String kind) async {
    final input = TextEditingController(), steps = TextEditingController();
    try {
      final result = await showDialog<bool>(
        context: context,
        builder: (c) => AlertDialog(
          title: Text(
            {'lists': '新增清單', 'templates': '新增常用', 'bundles': '新增工作範本'}[kind]!,
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: input,
                  maxLength: kind == 'bundles' ? 60 : 24,
                  decoration: const InputDecoration(labelText: '名稱'),
                ),
                if (kind == 'bundles')
                  TextField(
                    controller: steps,
                    minLines: 4,
                    maxLines: 8,
                    decoration: const InputDecoration(labelText: '每行一項子任務'),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(c),
              child: const Text('取消'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(c, true),
              child: const Text('新增'),
            ),
          ],
        ),
      );
      final name = input.text.trim();
      if (result != true || name.isEmpty) return;
      final items = steps.text
          .split('\n')
          .map((s) => s.trim())
          .where((s) => s.isNotEmpty)
          .toList();
      if (kind == 'bundles' && items.isEmpty) {
        info('請輸入子任務');
        return;
      }
      data[kind].add(
        kind == 'lists'
            ? {'name': name, 'id': uid(), 'color': '#107867'}
            : kind == 'bundles'
            ? {'name': name, 'steps': items}
            : name,
      );
      save();
    } finally {
      input.dispose();
      steps.dispose();
    }
  }

  void report() {
    final start = DateTime.now();
    final monday = DateTime(
      start.year,
      start.month,
      start.day - start.weekday + 1,
    ).millisecondsSinceEpoch;
    final result = StringBuffer();
    for (final group in ['本週完成', '已逾期', '等待回覆', '重要事項']) {
      result.writeln(group);
      for (final t in tasks.where(
        (t) => group == '本週完成'
            ? t['done'] && (t['completed'] ?? 0) >= monday
            : matches(t, group),
      )) {
        result.writeln("• ${t['name']} ${t['owner'] ?? ''}");
      }
    }
    showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('本週報告'),
        content: SingleChildScrollView(
          child: SelectableText(result.toString()),
        ),
        actions: [
          TextButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: result.toString()));
              Navigator.pop(c);
            },
            child: const Text('複製週報'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 880;
    final shown = tasks
        .where(
          (t) =>
              matches(t, view) &&
              '${t['name']} ${t['owner'] ?? ''} ${t['project'] ?? ''} ${t['nextStep'] ?? ''}'
                  .toLowerCase()
                  .contains(query.toLowerCase()),
        )
        .toList();
    int score(RowData t) =>
        (late(t, now()) ? 8 : 0) +
        (t['high'] == true ? 4 : 0) +
        (matches(t, '今天') ? 2 : 0) +
        (t['waiting'] == true ? 1 : 0);
    final ordered = tasks.where((t) => !t['done']).toList()
      ..sort((a, b) => score(b).compareTo(score(a)));
    Widget nav(String key, IconData icon, String label) => ListTile(
      selected: view == key,
      selectedTileColor: teal.withValues(alpha: 0.10),
      leading: Icon(icon),
      title: Text(label),
      trailing: Text(tasks.where((t) => matches(t, key)).length.toString()),
      onTap: () {
        if (!wide) Navigator.pop(context);
        setState(() => view = key);
      },
    );
    final menu = SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(12),
        children: [
          ListTile(
            leading: Image.asset('assets/logo.png', width: 36),
            title: const Text(
              '日序 Daylist',
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.bold),
            ),
          ),
          const SizedBox(height: 18),
          ListTile(
            leading: const Icon(Icons.file_download_outlined),
            title: const Text('Copilot 匯入'),
            onTap: () {
              if (!wide) Navigator.pop(context);
              importTasks();
            },
          ),
          for (final e in pages.entries) nav(e.key, e.value, e.key),
          const Divider(),
          ListTile(
            title: const Text('我的清單'),
            trailing: IconButton(
              icon: const Icon(Icons.add),
              onPressed: () => manage('lists'),
            ),
          ),
          for (final l in lists) nav(l['id'], Icons.folder_outlined, l['name']),
          ListTile(
            leading: const Icon(Icons.article_outlined),
            title: const Text('本週報告'),
            onTap: report,
          ),
          if (!company)
            ListTile(
              leading: const Icon(Icons.cloud_sync_outlined),
              title: const Text('跨裝置同步'),
              onTap: () => remote(false),
            ),
          if (!company)
            ListTile(
              leading: const Icon(Icons.auto_awesome_outlined),
              title: const Text('AI 待辦草稿'),
              onTap: () => remote(true),
            ),
          ListTile(
            leading: const Icon(Icons.settings_outlined),
            title: const Text('通知與備份'),
            onTap: settings,
          ),
        ],
      ),
    );
    return Scaffold(
      drawer: wide ? null : Drawer(child: menu),
      body: SafeArea(
        child: Row(
          children: [
            if (wide) SizedBox(width: 245, child: menu),
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 940),
                  child: CustomScrollView(
                    slivers: [
                      SliverPadding(
                        padding: EdgeInsets.symmetric(
                          horizontal: wide ? 36 : 16,
                          vertical: 14,
                        ),
                        sliver: SliverList.list(
                          children: [
                            Row(
                              children: [
                                if (!wide)
                                  Builder(
                                    builder: (c) => IconButton(
                                      icon: const Icon(Icons.menu),
                                      onPressed: () =>
                                          Scaffold.of(c).openDrawer(),
                                    ),
                                  ),
                                Expanded(child: Text(day(now()))),
                                IconButton(
                                  onPressed: calendar,
                                  icon: const Icon(
                                    Icons.calendar_month_outlined,
                                  ),
                                ),
                                IconButton(
                                  icon: const Icon(Icons.search),
                                  onPressed: () async {
                                    final s = await showDialog<String>(
                                      context: context,
                                      builder: (c) => AlertDialog(
                                        content: TextField(
                                          autofocus: true,
                                          decoration: const InputDecoration(
                                            hintText: '搜尋名稱或負責人',
                                          ),
                                          onSubmitted: (v) =>
                                              Navigator.pop(c, v),
                                        ),
                                      ),
                                    );
                                    if (s != null) setState(() => query = s);
                                  },
                                ),
                                IconButton(
                                  icon: Icon(
                                    enabled
                                        ? Icons.notifications_active_outlined
                                        : Icons.notifications_none,
                                  ),
                                  onPressed: settings,
                                ),
                              ],
                            ),
                            if (query.isNotEmpty)
                              InputChip(
                                label: Text(query),
                                onDeleted: () => setState(() => query = ''),
                              ),
                            Container(
                              padding: const EdgeInsets.all(22),
                              margin: const EdgeInsets.symmetric(vertical: 12),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(22),
                                gradient: const LinearGradient(
                                  colors: [
                                    Color(0xffdef5eb),
                                    Color(0xffb9e1d8),
                                  ],
                                ),
                              ),
                              child: DefaultTextStyle(
                                style: const TextStyle(
                                  color: Color(0xff154e42),
                                  height: 1.6,
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      pages.containsKey(view)
                                          ? view
                                          : lists.firstWhere(
                                              (l) => l['id'] == view,
                                            )['name'],
                                      style: const TextStyle(
                                        fontSize: 26,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                    Text(
                                      '待處理 ${ordered.length}    ·    逾期 ${tasks.where((t) => matches(t, '已逾期')).length}    ·    等待回覆 ${tasks.where((t) => t['waiting'] == true && !t['done']).length}',
                                    ),
                                    if (ordered.isNotEmpty)
                                      Text(
                                        '今日優先   ${ordered.first['name']}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                  ],
                                ),
                              ),
                            ),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: text,
                                    focusNode: focus,
                                    maxLength: 100,
                                    decoration: InputDecoration(
                                      counterText: '',
                                      hintText: listening ? '聆聽中…' : '新增待辦事項…',
                                      suffixIcon: IconButton(
                                        icon: Icon(
                                          listening
                                              ? Icons.stop_circle
                                              : Icons.mic_none,
                                        ),
                                        onPressed: listen,
                                      ),
                                    ),
                                    onSubmitted: (_) => edit(),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                FilledButton(
                                  onPressed: () => edit(),
                                  child: const Text('加入'),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            Wrap(
                              spacing: 7,
                              runSpacing: 4,
                              children: [
                                for (final String s in data['templates'])
                                  InputChip(
                                    label: Text(s),
                                    onPressed: () => edit(name: s),
                                    onDeleted: () async {
                                      if (await confirm('移除「$s」？')) {
                                        data['templates'].remove(s);
                                        save();
                                      }
                                    },
                                  ),
                                ActionChip(
                                  label: const Text('＋ 常用'),
                                  onPressed: () => manage('templates'),
                                ),
                                PopupMenuButton<int>(
                                  tooltip: '工作範本',
                                  onSelected: (i) {
                                    if (i < 0) {
                                      manage('bundles');
                                    } else {
                                      edit(bundle: data['bundles'][i]);
                                    }
                                  },
                                  itemBuilder: (_) => [
                                    for (final (i, b) in rows(
                                      data['bundles'],
                                    ).indexed)
                                      PopupMenuItem(
                                        value: i,
                                        child: Text(b['name']),
                                      ),
                                    const PopupMenuItem(
                                      value: -1,
                                      child: Text('＋ 自訂範本'),
                                    ),
                                  ],
                                  child: const Chip(label: Text('工作範本 ▾')),
                                ),
                              ],
                            ),
                            const SizedBox(height: 20),
                            Text(
                              '共 ${shown.length} 項',
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            if (shown.isEmpty)
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 50),
                                child: Center(child: Text('目前沒有符合的待辦')),
                              ),
                          ],
                        ),
                      ),
                      SliverPadding(
                        padding: EdgeInsets.symmetric(
                          horizontal: wide ? 32 : 12,
                        ),
                        sliver: SliverList.builder(
                          itemCount: shown.length,
                          itemBuilder: (c, i) {
                            final t = shown[i],
                                end = shown[i]['deadline'] ?? due(shown[i]);
                            final tags = [
                              if (t['high'] == true) '★ 重要',
                              if (t['project']?.isNotEmpty == true)
                                t['project'],
                              if (t['owner']?.isNotEmpty == true) t['owner'],
                              if (t['waiting'] == true) '等待回覆',
                              if (end != null) stamp(end),
                              if (t['cycle'] != null && t['cycle'] != 'none')
                                '重複',
                              if (rows(t['steps']).isNotEmpty)
                                '子任務 ${rows(t['steps']).where((s) => s['done']).length}/${rows(t['steps']).length}',
                            ];
                            return Card(
                              elevation: 0,
                              child: ListTile(
                                contentPadding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 5,
                                ),
                                leading: Checkbox(
                                  shape: const CircleBorder(),
                                  value: t['done'],
                                  onChanged: (_) => finish(t),
                                ),
                                title: Text(
                                  t['name'],
                                  style: TextStyle(
                                    decoration: t['done']
                                        ? TextDecoration.lineThrough
                                        : null,
                                  ),
                                ),
                                subtitle: tags.isEmpty
                                    ? null
                                    : Text(
                                        tags.join(' · '),
                                        style: TextStyle(
                                          color: late(t, now())
                                              ? Colors.deepOrange
                                              : null,
                                        ),
                                      ),
                                onTap: () => edit(task: t),
                                trailing: t['done']
                                    ? null
                                    : IconButton(
                                        icon: const Icon(Icons.alarm),
                                        onPressed: () => actions(t),
                                      ),
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
