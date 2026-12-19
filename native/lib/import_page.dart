part of 'main.dart';

class ImportPage extends StatefulWidget {
  final RowData data;
  final bool clipboard, company;
  const ImportPage(
    this.data,
    this.company, {
    super.key,
    this.clipboard = false,
  });
  @override
  State<ImportPage> createState() => _ImportPageState();
}

class _ImportPageState extends State<ImportPage> {
  final input = TextEditingController();
  List<RowData> items = [];
  List<RowData> get tasks => rows(widget.data['tasks']);
  late String list = widget.data['lists'][0]['id'];
  int preset = -1;
  String feedback = '';
  @override
  void initState() {
    super.initState();
    if (widget.clipboard) paste();
  }

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  Future<void> paste() async {
    try {
      final data = await Clipboard.getData('text/plain');
      if (!mounted) return;
      input.text = data?.text ?? '';
      preview(textRows(input.text));
    } catch (e) {
      message(e);
    }
  }

  void message(Object e) {
    if (mounted) setState(() => feedback = e.toString());
  }

  void preview(List<RowData> data) {
    final seen = <RowData>[];
    for (final r in data) {
      r['pick'] =
          !closed(r) &&
          match(r, tasks) == null &&
          match(r, seen) == null &&
          deadlineMs(r['deadline']) != -1;
      if (r['pick']) seen.add(r);
    }
    setState(() {
      items = data;
      feedback = '';
    });
  }

  Future<void> pick() async {
    try {
      final files = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['xlsx', 'csv', 'tsv', 'txt'],
      );
      if (files.isEmpty) return;
      final data = fileRows(files.first.name, await files.first.readAsBytes());
      if (mounted) preview(data);
    } catch (e) {
      message(e);
    }
  }

  Future<void> apply() async {
    try {
      final p = preset >= 0 ? widget.data['presets'][preset] : null;
      final result = mergeRows(
        items,
        tasks,
        list,
        preset == -2
            ? []
            : preset == -1
            ? [0]
            : [p['a'], p['b'], 0],
      );
      if (items.any((r) => r['pick'] == true && r['update'] != null)) {
        final ok = await showDialog<bool>(
          context: context,
          builder: (c) => AlertDialog(
            title: const Text('確認更新舊任務？'),
            content: const Text('追蹤紀錄與子任務會保留，選用提醒時將取代舊的三階段設定。'),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(c),
                child: const Text('取消'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(c, true),
                child: const Text('更新'),
              ),
            ],
          ),
        );
        if (ok != true || !mounted) return;
      }
      Navigator.pop(context, result);
    } catch (e) {
      message(e);
    }
  }

  Widget card(RowData r, int index) {
    final old = match(r, tasks);
    final invalid = deadlineMs(r['deadline']) == -1;
    final repeated =
        match(r, items.take(index).where((t) => t['pick'] == true).toList()) !=
        null;
    final skip = invalid || closed(r) || old?['done'] == true || repeated;
    final editable = old == null || r['update'] == old['id'];
    return Card(
      key: ObjectKey(r),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: r['pick'] == true,
              onChanged: skip || !editable
                  ? null
                  : (v) => setState(() => r['pick'] = v),
              title: Text(
                invalid
                    ? '日期有誤'
                    : repeated
                    ? '批次內重複'
                    : skip
                    ? '已完成或取消'
                    : old != null
                    ? '已有相符任務'
                    : '新增項目 ${index + 1}',
              ),
            ),
            if (old != null && !skip)
              TextButton(
                onPressed: () => setState(() {
                  r['update'] = editable ? null : old['id'];
                  r['pick'] = !editable;
                }),
                child: Text(editable ? '取消更新' : '更新舊任務'),
              ),
            for (final (i, k) in keys.indexed)
              TextFormField(
                initialValue: r[k],
                decoration: InputDecoration(
                  labelText: labels[i],
                  hintText: k == 'deadline' ? 'YYYY-MM-DD HH:mm' : 'TBD',
                ),
                onChanged: (v) => setState(() {
                  r[k] = v;
                  if (k == 'name' || k == 'project') r['update'] = null;
                  if (closed(r) ||
                      deadlineMs(r['deadline']) == -1 ||
                      match(r, tasks) != null && r['update'] == null) {
                    r['pick'] = false;
                  }
                }),
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Copilot 匯入中心')),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 740),
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              widget.company
                  ? '公司模式 · 本機解析，已停用外部 AI 與同步'
                  : '本機解析，不會讀取 Outlook 信箱',
            ),
            if (items.isEmpty) ...[
              const SizedBox(height: 14),
              const Text('在 Outlook 內建 Copilot 貼上提示詞，將回覆表格複製到這裡。'),
              TextButton(
                onPressed: () async {
                  await Clipboard.setData(
                    const ClipboardData(text: instructions),
                  );
                  message('已複製提示詞');
                },
                child: const Text('複製提示詞'),
              ),
              TextField(
                controller: input,
                maxLines: 6,
                decoration: const InputDecoration(
                  hintText: '貼上 Markdown、TSV 或 CSV 表格',
                  border: OutlineInputBorder(),
                ),
              ),
              Wrap(
                spacing: 8,
                children: [
                  TextButton(onPressed: paste, child: const Text('讀取剪貼簿')),
                  FilledButton(
                    onPressed: () {
                      try {
                        preview(textRows(input.text));
                      } catch (e) {
                        message(e);
                      }
                    },
                    child: const Text('預覽匯入'),
                  ),
                ],
              ),
              DropTarget(
                onDragDone: (event) async {
                  try {
                    final f = event.files.first;
                    final items = fileRows(f.name, await f.readAsBytes());
                    if (mounted) preview(items);
                  } catch (e) {
                    message(e);
                  }
                },
                child: OutlinedButton(
                  onPressed: pick,
                  child: const Text('選擇或拖入 XLSX、CSV、TSV'),
                ),
              ),
              TextButton(
                onPressed: () async {
                  try {
                    await FilePicker.saveFile(
                      fileName: 'Daylist.xlsx',
                      bytes: exportRows(tasks),
                      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    );
                  } catch (e) {
                    message(e);
                  }
                },
                child: const Text('匯出全部待辦 Excel'),
              ),
            ] else ...[
              DropdownButtonFormField<String>(
                initialValue: list,
                decoration: const InputDecoration(labelText: '目標清單'),
                items: [
                  for (final l in rows(widget.data['lists']))
                    DropdownMenuItem<String>(
                      value: l['id'],
                      child: Text(l['name']),
                    ),
                ],
                onChanged: (v) => list = v!,
              ),
              DropdownButtonFormField<int>(
                initialValue: preset,
                items: [
                  const DropdownMenuItem(value: -1, child: Text('期限當下提醒')),
                  const DropdownMenuItem(value: -2, child: Text('不新增提醒')),
                  for (final (i, p) in rows(widget.data['presets']).indexed)
                    DropdownMenuItem(value: i, child: Text(p['name'])),
                ],
                onChanged: (v) => preset = v!,
              ),
              const Text('只有日期時預設 17:00。未知請填 TBD。'),
              Wrap(
                children: [
                  TextButton(
                    onPressed: () => preview(
                      items.map((r) => copy(r)..remove('update')).toList(),
                    ),
                    child: const Text('選取全部新項目'),
                  ),
                  TextButton(
                    onPressed: () => setState(() {
                      for (final r in items) {
                        r['pick'] = false;
                        r.remove('update');
                      }
                    }),
                    child: const Text('取消全選'),
                  ),
                ],
              ),
              for (final (i, r) in items.indexed) card(r, i),
            ],
          ],
        ),
      ),
    ),
    bottomNavigationBar: SafeArea(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (feedback.isNotEmpty) Text(feedback, maxLines: 3),
          if (items.isNotEmpty)
            Wrap(
              children: [
                TextButton(
                  onPressed: () => setState(() {
                    items = [];
                    feedback = '';
                  }),
                  child: const Text('返回'),
                ),
                FilledButton(
                  onPressed: apply,
                  child: Text(
                    "批次建立待辦（${items.where((r) => r['pick'] == true).length}）",
                  ),
                ),
              ],
            ),
        ],
      ),
    ),
  );
}
