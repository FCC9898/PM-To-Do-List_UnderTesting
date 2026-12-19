import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/timezone.dart' as tz;
import 'package:window_manager/window_manager.dart';
import 'package:tray_manager/tray_manager.dart';
import 'package:hotkey_manager/hotkey_manager.dart';
import 'package:launch_at_startup/launch_at_startup.dart';

import 'planner.dart';

class Desktop {
  final void Function() quick;
  bool pinned = false, exiting = false;
  Desktop(this.quick);
  late final Window window = WindowManager.instance.getCurrent()!;
  final tray = TrayIcon.create();
  final login = LaunchAtLogin.createWithIdAndDisplayName(
    'Daylist.Native.Planner',
    'Daylist Native',
  );
  final menu = Menu.create()!;
  final items = <MenuItem>[];
  Future<void> setup() async {
    login?.setProgram(Platform.resolvedExecutable, []);
    if (tray == null) throw StateError('無法建立系統匣');
    tray!.icon = ImageAsset.fromAsset('assets/logo.png');
    tray!.addListener((e) {
      if (e is TrayIconClickedEvent) activate('open');
    });
    for (final entry in {
      'open': '開啟日序',
      'quick': '快速新增',
      'pin': '切換便利貼',
      'quit': '結束並停止提醒',
    }.entries) {
      final item = MenuItem.createWithLabelAndType(
        entry.value,
        MenuItemType.normal,
      )!;
      item.addListener((e) {
        if (e is MenuItemClickedEvent) activate(entry.key);
      });
      items.add(item);
      menu.addItem(item);
    }
    tray!.setContextMenu(menu);
    tray!.setContextMenuTrigger(ContextMenuTrigger.rightClicked);
    tray!.setVisible(true);
    window.addListener((event) {
      if (event is WindowCloseRequestedEvent && !exiting) {
        event.request.cancel();
        window.hide();
      }
      if (event is WindowMinimizedEvent) window.hide();
    });
    await hotKeyManager.register(
      HotKey(
        key: PhysicalKeyboardKey.space,
        modifiers: [HotKeyModifier.control, HotKeyModifier.shift],
      ),
      keyDownHandler: (_) => activate('quick'),
    );
  }

  void activate(String key) {
    if (key == 'quit') {
      exiting = true;
      window.close();
      return;
    }
    if (window.isMinimized) window.restore();
    window.show();
    window.focus();
    if (key == 'quick') quick();
    if (key == 'pin') {
      pinned = !pinned;
      window.isAlwaysOnTop = pinned;
      window.setSize(
        (pinned ? const Size(430, 620) : const Size(1080, 780)).toNative(),
        false,
      );
    }
  }
}

class Reminders {
  final plugin = FlutterLocalNotificationsPlugin();
  Timer? timer;
  List<Alarm> waiting = [];
  bool sound = true;
  int serial = 0;
  Future<void> _chain = Future.value();
  Future<void> init(void Function(String) open) async {
    const settings = InitializationSettings(
      iOS: DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false,
      ),
      windows: WindowsInitializationSettings(
        appName: '日序 Daylist',
        appUserModelId: 'Daylist.Native.Planner',
        guid: 'f2cbc013-9b9e-4427-a335-d049a5a26ded',
      ),
    );
    await plugin.initialize(
      settings: settings,
      onDidReceiveNotificationResponse: (r) {
        if (r.payload != null) open(r.payload!);
      },
    );
    final launch = await plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp == true &&
        launch?.notificationResponse?.payload != null) {
      open(launch!.notificationResponse!.payload!);
    }
  }

  Future<bool> grant() async {
    if (!Platform.isIOS) return true;
    return await plugin
            .resolvePlatformSpecificImplementation<
              IOSFlutterLocalNotificationsPlugin
            >()
            ?.requestPermissions(alert: true, sound: true, badge: true) ??
        false;
  }

  NotificationDetails get details => NotificationDetails(
    iOS: DarwinNotificationDetails(presentSound: sound),
    windows: WindowsNotificationDetails(
      audio: sound ? null : WindowsNotificationAudio.silent(),
    ),
  );
  Future<void> test() => plugin.show(
    id: 0,
    title: '日序',
    body: '通知測試',
    notificationDetails: details,
  );
  Future<int> schedule(RowData data, bool enabled, bool audio) {
    timer?.cancel();
    sound = audio;
    final revision = ++serial;
    final result = _chain.then((_) async {
      if (revision != serial) return 0;
      waiting = enabled
          ? plan(data, now(), repeats: Platform.isIOS ? 4 : 1)
          : [];
      if (Platform.isIOS) {
        await plugin.cancelAllPendingNotifications();
        int i = 0;
        for (final a in waiting.take(64)) {
          if (revision != serial || a.at <= now()) continue;
          await plugin.zonedSchedule(
            id: ++i,
            scheduledDate: tz.TZDateTime.fromMillisecondsSinceEpoch(
              tz.UTC,
              a.at,
            ),
            notificationDetails: details,
            androidScheduleMode: AndroidScheduleMode.exact,
            title: a.label,
            body: a.title,
            payload: a.task,
          );
        }
        return waiting.length - i;
      }
      if (enabled) arm(data, revision);
      return 0;
    });
    _chain = result.then<void>((_) {}, onError: (Object _) {});
    return result;
  }

  void arm(RowData data, int revision) {
    if (waiting.isEmpty || revision != serial) return;
    final delay = (waiting.first.at - now()).clamp(0, 60000);
    timer = Timer(Duration(milliseconds: delay), () async {
      final at = now();
      final dueNow = waiting
          .where((a) => a.at <= at && at - a.at < 3600000)
          .toList();
      if (dueNow.isEmpty && waiting.first.at > at) {
        if (revision == serial) arm(data, revision);
        return;
      }
      for (final a in dueNow) {
        if (serial != revision) return;
        try {
          await plugin.show(
            id: (a.task + a.at.toString()).hashCode & 0x7fffffff,
            title: a.label,
            body: a.title,
            notificationDetails: details,
            payload: a.task,
          );
        } catch (e) {
          stderr.writeln(e);
        }
      }
      if (revision == serial) {
        waiting = plan(data, at);
        arm(data, revision);
      }
    });
  }
}
