part of 'main.dart';

class Editor extends StatefulWidget {
  final RowData t, data;
  final bool existing;
  const Editor(this.t, this.data, this.existing, {super.key});
  @override
  State<Editor> createState() => _EditorState();
}

class _EditorState extends State<Editor> {
  RowData get t => widget.t;
  late final dates = times(t);
  final note = TextEditingController(), step = TextEditingController();
  @override
  void initState() {
    super.initState();
    t['steps'] ??= [];
    t['history'] ??= [];
    t['cycle'] ??= 'none';
  }

  @override
  void dispose() {
    note.dispose();
    step.dispose();
    super.dispose();
  }

  void error(String msg) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  Future<void> pick(int i) async {
    final old = i == 3 ? t['follow'] : dates[i];
    final d = old == null
        ? DateTime.now().add(const Duration(hours: 1))
        : dt(old);
    final date = await showDatePicker(
      context: context,
      initialDate: d,
      firstDate: DateTime(1970),
      lastDate: DateTime(9999, 12, 31),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(d),
    );
    if (time == null || !mounted) return;
    final x = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    ).millisecondsSinceEpoch;
    if (x <= now()) {
      error('請選擇未來時間');
      return;
    }
    setState(() {
      if (i == 3) {
        t['follow'] = x;
      } else {
        dates[i] = x;
      }
    });
  }

  Widget dateRow(int i, String label) {
    final v = i == 3 ? t['follow'] : dates[i];
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: const Icon(Icons.schedule),
      title: Text(label),
      subtitle: Text(v == null ? '選擇日期與時間' : stamp(v)),
      onTap: () => pick(i),
      trailing: v == null
          ? null
          : IconButton(
              icon: const Icon(Icons.clear),
              onPressed: () => setState(() {
                if (i == 3) {
                  t['follow'] = null;
                } else {
                  dates[i] = null;
                }
              }),
            ),
    );
  }

  Widget toggle(String key, String title) => SwitchListTile(
    contentPadding: EdgeInsets.zero,
    value: t[key] == true,
    title: Text(title),
    onChanged: (v) => setState(() {
      t[key] = v;
      if (key == 'waiting') {
        t['since'] = v ? now() : null;
        if (!v) t['follow'] = null;
      }
      if (key == 'nag') t['ack'] = false;
    }),
  );
  late String deadline = t['deadline'] == null ? '' : stamp(t['deadline']);
  void submit() {
    final end = deadlineMs(deadline);
    if (end == -1) return error('請確認交付期限格式');
    t['deadline'] = end;
    if ((t['name'] as String).trim().isEmpty) return error('請輸入待辦名稱');
    if (t['waiting'] == true && (t['owner'] ?? '').trim().isEmpty) {
      return error('請指定負責人');
    }
    final active = dates.nonNulls.toList();
    if (active.isEmpty && (t['cycle'] != 'none' || t['nag'] == true)) {
      return error('請至少設定一個提醒時間');
    }
    for (int i = 1; i < active.length; i++) {
      if (active[i] <= active[i - 1]) return error('提醒時間必須遞增');
    }
    if (t['cycle'] == 'custom' &&
        ((t['count'] ?? 0) < 1 || t['count'] > 3650)) {
      return error('請設定 1 到 3650 天');
    }
    if (due(t) != active.lastOrNull) {
      t.remove('anchor');
      t['ack'] = false;
    }
    t['times'] = dates;
    if (note.text.trim().isNotEmpty) {
      t['history'].insert(0, {'at': now(), 'note': note.text.trim()});
    }
    if (step.text.trim().isNotEmpty) {
      t['steps'].add({'name': step.text.trim(), 'done': false});
    }
    Navigator.pop(context, 'save');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(widget.existing ? '編輯待辦' : '新增待辦'),
      actions: [TextButton(onPressed: submit, child: const Text('儲存'))],
    ),
    body: Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 660),
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextFormField(
              initialValue: t['name'],
              maxLength: 100,
              decoration: const InputDecoration(labelText: '待辦名稱'),
              onChanged: (s) => t['name'] = s,
            ),
            DropdownButtonFormField<String>(
              initialValue: t['list'],
              isExpanded: true,
              decoration: const InputDecoration(labelText: '清單'),
              items: [
                for (final l in rows(widget.data['lists']))
                  DropdownMenuItem<String>(
                    value: l['id'],
                    child: Text(l['name']),
                  ),
              ],
              onChanged: (v) => t['list'] = v,
            ),
            ExpansionTile(
              title: const Text('專案與下一步'),
              initiallyExpanded: t['source'] != null,
              children: [
                for (final key in ['project', 'status', 'nextStep'])
                  TextFormField(
                    initialValue: t[key],
                    maxLength: key == 'project'
                        ? 120
                        : key == 'status'
                        ? 80
                        : 1000,
                    decoration: InputDecoration(
                      labelText: labels[keys.indexOf(key)],
                    ),
                    onChanged: (v) => t[key] = v,
                  ),
                TextFormField(
                  initialValue: deadline,
                  decoration: const InputDecoration(
                    labelText: '期限 YYYY-MM-DD HH:mm',
                  ),
                  onChanged: (v) => deadline = v,
                ),
              ],
            ),
            toggle('high', '重要事項'),
            TextFormField(
              initialValue: t['owner'],
              maxLength: 50,
              decoration: const InputDecoration(labelText: '負責人'),
              onChanged: (s) => t['owner'] = s,
            ),
            toggle('waiting', '等待回覆'),
            if (t['waiting'] == true) ...[
              dateRow(3, '下次追蹤'),
              TextField(
                controller: note,
                maxLength: 500,
                decoration: const InputDecoration(labelText: '本次追蹤結果'),
              ),
              TextButton(
                onPressed: () {
                  Clipboard.setData(
                    ClipboardData(
                      text:
                          "${t['owner'] ?? ''} 您好，想確認「${t['name']}」的進度與完成時間，謝謝！\nHi ${t['owner'] ?? ''}, could you share the status and ETA for ${t['name']}?",
                    ),
                  );
                  error('已複製催信草稿');
                },
                child: const Text('複製中英文催信'),
              ),
            ],
            for (final h in rows(t['history']))
              Text("${stamp(h['at'])} · ${h['note']}"),
            const Divider(),
            Text('三階段提醒', style: Theme.of(context).textTheme.titleMedium),
            for (int i = 0; i < 3; i++)
              dateRow(i, ['第一階段 · 準備', '第二階段 · 跟進', '第三階段 · 最後提醒'][i]),
            Wrap(
              spacing: 8,
              children: [
                for (final p in rows(widget.data['presets']))
                  ActionChip(
                    label: Text("${p['name']} −${p['a']} / −${p['b']} 分"),
                    onPressed: () {
                      final last = dates[2];
                      if (last == null ||
                          last - (p['a'] as int) * 60000 <= now()) {
                        return error('請先選足夠晚的第三階段時間');
                      }
                      setState(() {
                        dates[0] = last - (p['a'] as int) * 60000;
                        dates[1] = last - (p['b'] as int) * 60000;
                      });
                    },
                  ),
              ],
            ),
            toggle('nag', '最後提醒後每 10 分鐘再提醒'),
            DropdownButtonFormField<String>(
              initialValue: t['cycle'],
              decoration: const InputDecoration(labelText: '完成後重複'),
              items: [
                for (final e in {
                  'none': '不重複',
                  'workday': '每個工作日',
                  'day': '每天',
                  'week': '每週',
                  'month': '每月',
                  'custom': '自訂',
                }.entries)
                  DropdownMenuItem(value: e.key, child: Text(e.value)),
              ],
              onChanged: (v) => setState(() => t['cycle'] = v),
            ),
            if (t['cycle'] == 'custom')
              TextFormField(
                initialValue: t['count']?.toString(),
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: '間隔天數'),
                onChanged: (s) => t['count'] = int.tryParse(s),
              ),
            const SizedBox(height: 20),
            for (final s in rows(t['steps']))
              CheckboxListTile(
                value: s['done'],
                title: Text(s['name']),
                onChanged: (v) => setState(() => s['done'] = v),
                secondary: IconButton(
                  icon: const Icon(Icons.remove_circle_outline),
                  onPressed: () => setState(() => t['steps'].remove(s)),
                ),
              ),
            TextField(
              controller: step,
              maxLength: 160,
              decoration: InputDecoration(
                labelText: '新增子任務',
                suffixIcon: IconButton(
                  icon: const Icon(Icons.add),
                  onPressed: () {
                    if (step.text.trim().isEmpty) return;
                    setState(() {
                      t['steps'].add({'name': step.text.trim(), 'done': false});
                      step.clear();
                    });
                  },
                ),
              ),
            ),
            FilledButton(onPressed: submit, child: const Text('儲存待辦')),
            if (widget.existing)
              TextButton(
                onPressed: () async {
                  final ok = await showDialog<bool>(
                    context: context,
                    builder: (c) => AlertDialog(
                      title: const Text('刪除此待辦和所有提醒？'),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.pop(c),
                          child: const Text('取消'),
                        ),
                        TextButton(
                          onPressed: () => Navigator.pop(c, true),
                          child: const Text('刪除'),
                        ),
                      ],
                    ),
                  );
                  if (context.mounted && ok == true) {
                    Navigator.pop(context, 'delete');
                  }
                },
                child: const Text('刪除待辦', style: TextStyle(color: Colors.red)),
              ),
          ],
        ),
      ),
    ),
  );
}
