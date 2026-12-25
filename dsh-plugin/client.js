/**
 * Client half of dsh-gitgit.
 *
 * Entry points: conversation.sessions header utilities (top bar),
 * sidebar.footer.action (left sidebar), sidebar.panellist (gitgit page), and
 * a global keyboard shortcut. All four are toggled on the bundle's own
 * plugins.bundle.config page in Plugins. DSH keeps plugin configuration out
 * of the top-level Settings panel.
 *
 * Open in: Right Sidebar (default) opens a DSH-native gitgit tab beside the
 * Conversation; Main panel shows it in the main panel; System browser opens
 * the system default browser. Every quick entry follows this one choice.
 */
window.__ModuleLoader__.load({
  id: 'dsh-gitgit',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const Fragment = React.Fragment;
    const useSyncExternalStore = React.useSyncExternalStore;

    const NS = 'gitgit';
    const SITE_URL = 'https://gitgit.songsong.win/';
    const SITE_MIRROR = 'https://gitgit.pages.dev/';
    const PLUGIN_VERSION = '0.2.1';
    const CHANGELOG_URL = 'https://github.com/songoao25/gitgit/releases';
    const PREFS_KEY = 'dsh-gitgit.prefs.v3';
    const LEGACY_PREFS_KEYS = ['dsh-gitgit.prefs.v2', 'dsh-gitgit.prefs.v1'];
    const COMMAND_ID = 'gitgit.open';

    const zh = {
      'action.open': '打开 gitgit',
      'action.failed': '没能打开 gitgit，请到「插件 → gitgit」页重试。',
      'settings.opening': '打开位置',
      'settings.openingDesc': '会话顶栏按钮、左侧栏底部入口和快捷键都按这里打开。',
      'settings.launchSide': '右侧栏',
      'settings.launchMain': '主面板',
      'settings.launchExternal': '系统浏览器',
      'settings.openNow': '打开 gitgit',
      'settings.entries': '入口',
      'settings.topbar': '会话顶栏',
      'settings.topbarDesc': '在会话顶栏右侧显示 gitgit 按钮。',
      'settings.sidebar': '左侧栏底部',
      'settings.sidebarDesc': '在左侧栏底部、设置上方显示 gitgit 入口。',
      'settings.panel': '左侧栏导航',
      'settings.panelDesc': '在左侧栏导航显示 gitgit 图标；点开后切到主面板。',
      'settings.shortcut': '快捷键',
      'settings.shortcutDesc': '默认 ⌘⇧G（Windows / Linux 为 Ctrl+Shift+G）。',
      'settings.advanced': '高级',
      'settings.advancedHint': '网络线路',
      'settings.network': '网络线路',
      'settings.networkDesc': '一般保持「自动」即可。',
      'settings.networkAuto': '自动',
      'settings.networkCn': '国内通道',
      'settings.networkGlobal': '国际通道',
      'settings.networkHint': '切换后会重新加载当前 gitgit 页面。',
      'settings.reset': '恢复默认',
      'settings.changelog': '更新记录',
      'settings.shortcutCurrent': '当前快捷键：',
      'settings.shortcutNone': '未设置',
      'settings.shortcutRecord': '修改快捷键',
      'settings.shortcutRecording': '请按新组合…（Esc 取消）',
      'settings.shortcutReset': '恢复默认快捷键',
      'settings.shortcutNeedModifier': '请至少按住 Ctrl、Command 或 Alt 之一（F1–F24 除外）。',
      'settings.shortcutUnsupported': '这个按键不支持，换一个组合试试。',
      'settings.shortcutConflict': '这个组合已被其他命令占用，换一个组合。',
      'settings.shortcutSaved': '快捷键已更新。',
      'settings.shortcutSaveFailed': '保存失败，请重试。',
      'settings.shortcutNativeFailed': '当前环境无法录制快捷键。',
      'settings.shortcutDisabled': '开启「快捷键」后可自定义。',
      'panel.label': 'gitgit',
      'native.loading': '正在加载 gitgit 页面…',
      'native.loadError': '没能加载 gitgit 热榜',
      'native.openWeb': '用浏览器打开',
      'native.mirror': '用备用入口重试',
      'native.mirrorHint': '直连打不开？试下 gitgit.pages.dev 备用入口。',
      'command.open': '打开 gitgit',
      'command.disabled': 'gitgit 快捷键已在插件设置中关闭',
      'command.noSession': '先打开一个会话',
    };
    const en = {
      'action.open': 'Open gitgit',
      'action.failed': 'Could not open gitgit. Retry from Plugins → gitgit.',
      'settings.opening': 'Open in',
      'settings.openingDesc': 'The Conversation top bar button, left sidebar footer entry, and shortcut all open gitgit here.',
      'settings.launchSide': 'Right sidebar',
      'settings.launchMain': 'Main panel',
      'settings.launchExternal': 'System browser',
      'settings.openNow': 'Open gitgit',
      'settings.entries': 'Entry points',
      'settings.topbar': 'Conversation top bar',
      'settings.topbarDesc': 'Show a gitgit button at the right of the Conversation top bar.',
      'settings.sidebar': 'Left sidebar footer',
      'settings.sidebarDesc': 'Show a gitgit entry at the bottom of the left sidebar, above Settings.',
      'settings.panel': 'Left sidebar navigation',
      'settings.panelDesc': 'Show the gitgit icon in left sidebar navigation; opens in the main panel.',
      'settings.shortcut': 'Keyboard shortcut',
      'settings.shortcutDesc': 'Default: ⌘⇧G (Ctrl+Shift+G on Windows / Linux).',
      'settings.advanced': 'Advanced',
      'settings.advancedHint': 'Network route',
      'settings.network': 'Network route',
      'settings.networkDesc': 'Auto is the right choice for most networks.',
      'settings.networkAuto': 'Auto',
      'settings.networkCn': 'Domestic relay',
      'settings.networkGlobal': 'Global direct',
      'settings.networkHint': 'Changing the route reloads gitgit.',
      'settings.reset': 'Restore defaults',
      'settings.changelog': 'Release notes',
      'settings.shortcutCurrent': 'Current shortcut: ',
      'settings.shortcutNone': 'Not set',
      'settings.shortcutRecord': 'Change shortcut',
      'settings.shortcutRecording': 'Press a new combination… (Esc to cancel)',
      'settings.shortcutReset': 'Reset shortcut',
      'settings.shortcutNeedModifier': 'Hold Ctrl, Command, or Alt as well (except F1–F24).',
      'settings.shortcutUnsupported': 'That key is not supported. Try another combination.',
      'settings.shortcutConflict': 'Another command uses that combination. Try another one.',
      'settings.shortcutSaved': 'Shortcut updated.',
      'settings.shortcutSaveFailed': 'Could not save. Try again.',
      'settings.shortcutNativeFailed': 'Shortcut recording is unavailable in this environment.',
      'settings.shortcutDisabled': 'Turn on Keyboard shortcut to customize it.',
      'panel.label': 'gitgit',
      'native.loading': 'Loading gitgit…',
      'native.loadError': 'Could not load the gitgit hot list',
      'native.openWeb': 'Open in browser',
      'native.mirror': 'Retry via mirror',
      'native.mirrorHint': 'Direct entry not loading? Try the gitgit.pages.dev mirror.',
      'command.open': 'Open gitgit',
      'command.disabled': 'The gitgit shortcut is turned off in the plugin settings',
      'command.noSession': 'Open a Conversation first',
    };

    const de = {
      'action.open': "gitgit öffnen",
      'action.failed': "gitgit konnte nicht geöffnet werden. Erneut unter Plugins → gitgit versuchen.",
      'settings.opening': "Öffnen in",
      'settings.openingDesc': "Schaltfläche in der Unterhaltungsleiste, Eintrag unten in der linken Seitenleiste und Tastenkürzel öffnen gitgit hier.",
      'settings.launchSide': "Rechte Seitenleiste",
      'settings.launchMain': "Hauptpanel",
      'settings.launchExternal': "Systembrowser",
      'settings.openNow': "gitgit öffnen",
      'settings.entries': "Eingabepunkte",
      'settings.topbar': "Unterhaltungsleiste",
      'settings.topbarDesc': "gitgit-Schaltfläche rechts in der Unterhaltungsleiste anzeigen.",
      'settings.sidebar': "Fuß der linken Seitenleiste",
      'settings.sidebarDesc': "gitgit-Eintrag unten in der linken Seitenleiste über den Einstellungen anzeigen.",
      'settings.panel': "Navigation der linken Seitenleiste",
      'settings.panelDesc': "gitgit-Symbol in der Navigation der linken Seitenleiste anzeigen; öffnet im Hauptpanel.",
      'settings.shortcut': "Tastenkürzel",
      'settings.shortcutDesc': "Standard: ⌘⇧G (unter Windows/Linux Ctrl+Shift+G).",
      'settings.advanced': "Erweitert",
      'settings.advancedHint': "Netzwerkroute",
      'settings.network': "Netzwerkroute",
      'settings.networkDesc': "Automatisch ist für die meisten Netzwerke die richtige Wahl.",
      'settings.networkAuto': "Automatisch",
      'settings.networkCn': "Inländischer Relay",
      'settings.networkGlobal': "Global direkt",
      'settings.networkHint': "Ein Wechsel der Route lädt gitgit neu.",
      'settings.reset': "Standard wiederherstellen",
      'settings.changelog': "Versionshinweise",
      'settings.shortcutCurrent': "Aktuelles Tastenkürzel: ",
      'settings.shortcutNone': "Nicht festgelegt",
      'settings.shortcutRecord': "Tastenkürzel ändern",
      'settings.shortcutRecording': "Neue Kombination drücken… (Esc zum Abbrechen)",
      'settings.shortcutReset': "Tastenkürzel zurücksetzen",
      'settings.shortcutNeedModifier': "Zusätzlich Ctrl, Command oder Alt halten (außer F1–F24).",
      'settings.shortcutUnsupported': "Diese Taste wird nicht unterstützt. Andere Kombination versuchen.",
      'settings.shortcutConflict': "Eine andere Aktion verwendet diese Kombination. Andere wählen.",
      'settings.shortcutSaved': "Tastenkürzel aktualisiert.",
      'settings.shortcutSaveFailed': "Speichern fehlgeschlagen. Erneut versuchen.",
      'settings.shortcutNativeFailed': "Tastenkürzel-Aufnahme ist in dieser Umgebung nicht verfügbar.",
      'settings.shortcutDisabled': "Tastenkürzel aktivieren, um es anzupassen.",
      'panel.label': "gitgit",
      'native.loading': "gitgit wird geladen…",
      'native.loadError': "gitgit-Hotlist konnte nicht geladen werden",
      'native.openWeb': "Im Browser öffnen",
      'native.mirror': "Über Mirror erneut versuchen",
      'native.mirrorHint': "Direktzugriff lädt nicht? Mirror gitgit.pages.dev versuchen.",
      'command.open': "gitgit öffnen",
      'command.disabled': "Das gitgit-Tastenkürzel ist in den Plugin-Einstellungen deaktiviert",
      'command.noSession': "Zuerst eine Unterhaltung öffnen",
    };
    const es = {
      'action.open': "Abrir gitgit",
      'action.failed': "No se pudo abrir gitgit. Reintenta desde Plugins → gitgit.",
      'settings.opening': "Abrir en",
      'settings.openingDesc': "El botón de la barra de la conversación, la entrada inferior de la barra lateral izquierda y el atajo abren gitgit aquí.",
      'settings.launchSide': "Barra lateral derecha",
      'settings.launchMain': "Panel principal",
      'settings.launchExternal': "Navegador del sistema",
      'settings.openNow': "Abrir gitgit",
      'settings.entries': "Puntos de entrada",
      'settings.topbar': "Barra de la conversación",
      'settings.topbarDesc': "Mostrar un botón de gitgit a la derecha de la barra de la conversación.",
      'settings.sidebar': "Pie de la barra lateral izquierda",
      'settings.sidebarDesc': "Mostrar una entrada de gitgit al final de la barra lateral izquierda, sobre Ajustes.",
      'settings.panel': "Navegación de la barra lateral izquierda",
      'settings.panelDesc': "Mostrar el icono de gitgit en la navegación izquierda; se abre en el panel principal.",
      'settings.shortcut': "Atajo de teclado",
      'settings.shortcutDesc': "Predeterminado: ⌘⇧G (Ctrl+Shift+G en Windows/Linux).",
      'settings.advanced': "Avanzado",
      'settings.advancedHint': "Ruta de red",
      'settings.network': "Ruta de red",
      'settings.networkDesc': "Automático es la mejor opción para la mayoría de redes.",
      'settings.networkAuto': "Automático",
      'settings.networkCn': "Relé nacional",
      'settings.networkGlobal': "Directo global",
      'settings.networkHint': "Cambiar la ruta recarga gitgit.",
      'settings.reset': "Restaurar valores",
      'settings.changelog': "Notas de versión",
      'settings.shortcutCurrent': "Atajo actual: ",
      'settings.shortcutNone': "Sin definir",
      'settings.shortcutRecord': "Cambiar atajo",
      'settings.shortcutRecording': "Pulsa una nueva combinación… (Esc para cancelar)",
      'settings.shortcutReset': "Restablecer atajo",
      'settings.shortcutNeedModifier': "Mantén también Ctrl, Command o Alt (salvo F1–F24).",
      'settings.shortcutUnsupported': "Esa tecla no es compatible. Prueba otra combinación.",
      'settings.shortcutConflict': "Otro comando usa esa combinación. Prueba otra.",
      'settings.shortcutSaved': "Atajo actualizado.",
      'settings.shortcutSaveFailed': "No se pudo guardar. Inténtalo de nuevo.",
      'settings.shortcutNativeFailed': "La grabación de atajos no está disponible en este entorno.",
      'settings.shortcutDisabled': "Activa Atajo de teclado para personalizarlo.",
      'panel.label': "gitgit",
      'native.loading': "Cargando gitgit…",
      'native.loadError': "No se pudo cargar la lista de tendencias de gitgit",
      'native.openWeb': "Abrir en el navegador",
      'native.mirror': "Reintentar con el espejo",
      'native.mirrorHint': "¿No carga el acceso directo? Prueba el espejo gitgit.pages.dev.",
      'command.open': "Abrir gitgit",
      'command.disabled': "El atajo de gitgit está desactivado en los ajustes del plugin",
      'command.noSession': "Abre primero una conversación",
    };
    const fr = {
      'action.open': "Ouvrir gitgit",
      'action.failed': "Impossible d’ouvrir gitgit. Réessayez depuis Plugins → gitgit.",
      'settings.opening': "Ouvrir dans",
      'settings.openingDesc': "Le bouton de la barre de conversation, l’entrée en bas de la barre latérale gauche et le raccourci ouvrent gitgit ici.",
      'settings.launchSide': "Barre latérale droite",
      'settings.launchMain': "Panneau principal",
      'settings.launchExternal': "Navigateur système",
      'settings.openNow': "Ouvrir gitgit",
      'settings.entries': "Points d’entrée",
      'settings.topbar': "Barre de conversation",
      'settings.topbarDesc': "Afficher un bouton gitgit à droite de la barre de conversation.",
      'settings.sidebar': "Bas de la barre latérale gauche",
      'settings.sidebarDesc': "Afficher une entrée gitgit en bas de la barre latérale gauche, au-dessus des Paramètres.",
      'settings.panel': "Navigation de la barre latérale gauche",
      'settings.panelDesc': "Afficher l’icône gitgit dans la navigation gauche ; s’ouvre dans le panneau principal.",
      'settings.shortcut': "Raccourci clavier",
      'settings.shortcutDesc': "Par défaut : ⌘⇧G (Ctrl+Shift+G sous Windows/Linux).",
      'settings.advanced': "Avancé",
      'settings.advancedHint': "Itinéraire réseau",
      'settings.network': "Itinéraire réseau",
      'settings.networkDesc': "Automatique convient à la plupart des réseaux.",
      'settings.networkAuto': "Automatique",
      'settings.networkCn': "Relais national",
      'settings.networkGlobal': "Direct mondial",
      'settings.networkHint': "Changer l’itinéraire recharge gitgit.",
      'settings.reset': "Rétablir les valeurs par défaut",
      'settings.changelog': "Notes de version",
      'settings.shortcutCurrent': "Raccourci actuel : ",
      'settings.shortcutNone': "Non défini",
      'settings.shortcutRecord': "Modifier le raccourci",
      'settings.shortcutRecording': "Appuyez sur une nouvelle combinaison… (Échap pour annuler)",
      'settings.shortcutReset': "Réinitialiser le raccourci",
      'settings.shortcutNeedModifier': "Maintenez aussi Ctrl, Command ou Alt (sauf F1–F24).",
      'settings.shortcutUnsupported': "Cette touche n’est pas prise en charge. Essayez une autre combinaison.",
      'settings.shortcutConflict': "Une autre commande utilise cette combinaison. Essayez-en une autre.",
      'settings.shortcutSaved': "Raccourci mis à jour.",
      'settings.shortcutSaveFailed': "Échec de l’enregistrement. Réessayez.",
      'settings.shortcutNativeFailed': "L’enregistrement des raccourcis n’est pas disponible dans cet environnement.",
      'settings.shortcutDisabled': "Activez Raccourci clavier pour le personnaliser.",
      'panel.label': "gitgit",
      'native.loading': "Chargement de gitgit…",
      'native.loadError': "Impossible de charger la liste des tendances gitgit",
      'native.openWeb': "Ouvrir dans le navigateur",
      'native.mirror': "Réessayer via le miroir",
      'native.mirrorHint': "L’accès direct ne charge pas ? Essayez le miroir gitgit.pages.dev.",
      'command.open': "Ouvrir gitgit",
      'command.disabled': "Le raccourci gitgit est désactivé dans les paramètres du plugin",
      'command.noSession': "Ouvrez d’abord une conversation",
    };
    const ja = {
      'action.open': "gitgit を開く",
      'action.failed': "gitgit を開けませんでした。プラグイン → gitgit から再試行してください。",
      'settings.opening': "開く場所",
      'settings.openingDesc': "会話トップバーのボタン、左サイドバー下部の入口、ショートカットはすべてここで指定した場所に gitgit を開きます。",
      'settings.launchSide': "右サイドバー",
      'settings.launchMain': "メインパネル",
      'settings.launchExternal': "システムブラウザー",
      'settings.openNow': "gitgit を開く",
      'settings.entries': "入口",
      'settings.topbar': "会話トップバー",
      'settings.topbarDesc': "会話トップバーの右側に gitgit ボタンを表示します。",
      'settings.sidebar': "左サイドバー下部",
      'settings.sidebarDesc': "左サイドバーの下部、設定の上に gitgit の入口を表示します。",
      'settings.panel': "左サイドバーのナビゲーション",
      'settings.panelDesc': "左サイドバーのナビゲーションに gitgit アイコンを表示し、クリックでメインパネルに開きます。",
      'settings.shortcut': "キーボードショートカット",
      'settings.shortcutDesc': "既定：⌘⇧G（Windows / Linux は Ctrl+Shift+G）。",
      'settings.advanced': "詳細設定",
      'settings.advancedHint': "ネットワーク経路",
      'settings.network': "ネットワーク経路",
      'settings.networkDesc': "ほとんどの環境では「自動」のままで問題ありません。",
      'settings.networkAuto': "自動",
      'settings.networkCn': "国内リレー",
      'settings.networkGlobal': "グローバル直結",
      'settings.networkHint': "経路を変更すると gitgit を再読み込みします。",
      'settings.reset': "既定値に戻す",
      'settings.changelog': "更新履歴",
      'settings.shortcutCurrent': "現在のショートカット：",
      'settings.shortcutNone': "未設定",
      'settings.shortcutRecord': "ショートカットを変更",
      'settings.shortcutRecording': "新しい組み合わせを押してください…（Esc でキャンセル）",
      'settings.shortcutReset': "ショートカットを初期化",
      'settings.shortcutNeedModifier': "Ctrl・Command・Alt のいずれかも押してください（F1–F24 を除く）。",
      'settings.shortcutUnsupported': "このキーには対応していません。別の組み合わせを試してください。",
      'settings.shortcutConflict': "この組み合わせは他のコマンドで使用されています。別の組み合わせを選んでください。",
      'settings.shortcutSaved': "ショートカットを更新しました。",
      'settings.shortcutSaveFailed': "保存できませんでした。再試行してください。",
      'settings.shortcutNativeFailed': "この環境ではショートカットを記録できません。",
      'settings.shortcutDisabled': "「キーボードショートカット」をオンにすると変更できます。",
      'panel.label': "gitgit",
      'native.loading': "gitgit を読み込み中…",
      'native.loadError': "gitgit の人気リストを読み込めませんでした",
      'native.openWeb': "ブラウザーで開く",
      'native.mirror': "ミラーで再試行",
      'native.mirrorHint': "直接開けない場合は gitgit.pages.dev のミラーをお試しください。",
      'command.open': "gitgit を開く",
      'command.disabled': "gitgit のショートカットはプラグイン設定で無効になっています",
      'command.noSession': "先に会話を開いてください",
    };
    const pt = {
      'action.open': "Abrir o gitgit",
      'action.failed': "Não foi possível abrir o gitgit. Tente de novo em Plugins → gitgit.",
      'settings.opening': "Abrir em",
      'settings.openingDesc': "O botão da barra da conversa, a entrada inferior da barra lateral esquerda e o atalho abrem o gitgit aqui.",
      'settings.launchSide': "Barra lateral direita",
      'settings.launchMain': "Painel principal",
      'settings.launchExternal': "Navegador do sistema",
      'settings.openNow': "Abrir gitgit",
      'settings.entries': "Pontos de entrada",
      'settings.topbar': "Barra da conversa",
      'settings.topbarDesc': "Mostrar um botão do gitgit à direita da barra da conversa.",
      'settings.sidebar': "Rodapé da barra lateral esquerda",
      'settings.sidebarDesc': "Mostrar uma entrada do gitgit no fim da barra lateral esquerda, acima de Configurações.",
      'settings.panel': "Navegação da barra lateral esquerda",
      'settings.panelDesc': "Mostrar o ícone do gitgit na navegação esquerda; abre no painel principal.",
      'settings.shortcut': "Atalho de teclado",
      'settings.shortcutDesc': "Padrão: ⌘⇧G (Ctrl+Shift+G no Windows/Linux).",
      'settings.advanced': "Avançado",
      'settings.advancedHint': "Rota de rede",
      'settings.network': "Rota de rede",
      'settings.networkDesc': "Automático é a melhor opção para a maioria das redes.",
      'settings.networkAuto': "Automático",
      'settings.networkCn': "Relay doméstico",
      'settings.networkGlobal': "Direto global",
      'settings.networkHint': "Alterar a rota recarrega o gitgit.",
      'settings.reset': "Restaurar padrões",
      'settings.changelog': "Notas da versão",
      'settings.shortcutCurrent': "Atalho atual: ",
      'settings.shortcutNone': "Não definido",
      'settings.shortcutRecord': "Alterar atalho",
      'settings.shortcutRecording': "Pressione uma nova combinação… (Esc para cancelar)",
      'settings.shortcutReset': "Redefinir atalho",
      'settings.shortcutNeedModifier': "Segure também Ctrl, Command ou Alt (exceto F1–F24).",
      'settings.shortcutUnsupported': "Essa tecla não é suportada. Tente outra combinação.",
      'settings.shortcutConflict': "Outro comando usa essa combinação. Tente outra.",
      'settings.shortcutSaved': "Atalho atualizado.",
      'settings.shortcutSaveFailed': "Não foi possível salvar. Tente de novo.",
      'settings.shortcutNativeFailed': "A gravação de atalhos não está disponível neste ambiente.",
      'settings.shortcutDisabled': "Ative Atalho de teclado para personalizar.",
      'panel.label': "gitgit",
      'native.loading': "Carregando gitgit…",
      'native.loadError': "Não foi possível carregar a lista de tendências do gitgit",
      'native.openWeb': "Abrir no navegador",
      'native.mirror': "Tentar pelo espelho",
      'native.mirrorHint': "A entrada direta não carrega? Tente o espelho gitgit.pages.dev.",
      'command.open': "Abrir gitgit",
      'command.disabled': "O atalho do gitgit está desativado nas configurações do plugin",
      'command.noSession': "Abra uma conversa primeiro",
    };
    const ru = {
      'action.open': "Открыть gitgit",
      'action.failed': "Не удалось открыть gitgit. Повторите в разделе «Плагины → gitgit».",
      'settings.opening': "Открывать в",
      'settings.openingDesc': "Кнопка в верхней панели диалога, нижний пункт левой боковой панели и сочетание клавиш открывают gitgit в выбранном месте.",
      'settings.launchSide': "Правая боковая панель",
      'settings.launchMain': "Главная панель",
      'settings.launchExternal': "Системный браузер",
      'settings.openNow': "Открыть gitgit",
      'settings.entries': "Точки входа",
      'settings.topbar': "Верхняя панель диалога",
      'settings.topbarDesc': "Показать кнопку gitgit справа в верхней панели диалога.",
      'settings.sidebar': "Низ левой боковой панели",
      'settings.sidebarDesc': "Показать пункт gitgit внизу левой боковой панели, над настройками.",
      'settings.panel': "Навигация левой боковой панели",
      'settings.panelDesc': "Показать значок gitgit в навигации слева; открывает главную панель.",
      'settings.shortcut': "Сочетание клавиш",
      'settings.shortcutDesc': "По умолчанию: ⌘⇧G (Ctrl+Shift+G в Windows/Linux).",
      'settings.advanced': "Дополнительно",
      'settings.advancedHint': "Сетевой маршрут",
      'settings.network': "Сетевой маршрут",
      'settings.networkDesc': "Для большинства сетей подходит «Авто».",
      'settings.networkAuto': "Авто",
      'settings.networkCn': "Локальный ретранслятор",
      'settings.networkGlobal': "Глобальный прямой",
      'settings.networkHint': "Смена маршрута перезагружает gitgit.",
      'settings.reset': "Сбросить настройки",
      'settings.changelog': "Список изменений",
      'settings.shortcutCurrent': "Текущее сочетание: ",
      'settings.shortcutNone': "Не задано",
      'settings.shortcutRecord': "Изменить сочетание",
      'settings.shortcutRecording': "Нажмите новую комбинацию… (Esc — отмена)",
      'settings.shortcutReset': "Сбросить сочетание",
      'settings.shortcutNeedModifier': "Удерживайте также Ctrl, Command или Alt (кроме F1–F24).",
      'settings.shortcutUnsupported': "Эта клавиша не поддерживается. Попробуйте другое сочетание.",
      'settings.shortcutConflict': "Это сочетание занято другой командой. Выберите другое.",
      'settings.shortcutSaved': "Сочетание обновлено.",
      'settings.shortcutSaveFailed': "Не удалось сохранить. Попробуйте ещё раз.",
      'settings.shortcutNativeFailed': "Запись сочетаний недоступна в этой среде.",
      'settings.shortcutDisabled': "Включите «Сочетание клавиш», чтобы настроить его.",
      'panel.label': "gitgit",
      'native.loading': "Загрузка gitgit…",
      'native.loadError': "Не удалось загрузить список популярного в gitgit",
      'native.openWeb': "Открыть в браузере",
      'native.mirror': "Повторить через зеркало",
      'native.mirrorHint': "Прямой адрес не загружается? Попробуйте зеркало gitgit.pages.dev.",
      'command.open': "Открыть gitgit",
      'command.disabled': "Сочетание клавиш gitgit отключено в настройках плагина",
      'command.noSession': "Сначала откройте диалог",
    };
    const CSS = [
      '.gg-mark{display:block;flex:none}',
      '.gg-brand{font-family:ui-serif,"New York",Georgia,"Songti SC",serif;font-weight:800;letter-spacing:-.02em;line-height:1.25}',
      '.gg-webfeed{position:relative;box-sizing:border-box;width:100%;min-height:320px;margin:0;padding:0;overflow:hidden;border-radius:0;background:transparent}',
      '.gg-webfeed-view{display:flex;width:100%;height:100%;border:0;border-radius:0;overflow:hidden;background:transparent}',
      '.gg-sidefeed{display:flex;flex:1 1 auto;min-height:0;width:100%;height:100%}',
      '.gg-webfeed.gg-webfeed-side{flex:1 1 auto;height:100%;min-height:0}',
      '.gg-webfeed-loading{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);font-size:13px;pointer-events:none}',
      '.gg-webfeed-error{box-sizing:border-box;padding:48px 28px;color:var(--dsw-alias-label-primary)}',
      '.gg-webfeed-detail{margin:8px 0 14px;font-size:12px;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.gg-webfeed-actions{display:flex;flex-wrap:wrap;gap:8px}',
      '.gg-tb{position:relative;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:1;white-space:nowrap;cursor:pointer}',
      '.gg-tb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.gg-tb:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-tb:focus-visible,.gg-side:focus-visible,.gg-switch:focus-visible,.gg-btn:focus-visible,.gg-nbtn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
      '@container (max-width: 520px){.gg-tb{padding:0 5px}.gg-tb-label{font-size:12px}}',
      '.gg-tb:hover::after,.gg-tb:focus-visible::after{content:attr(aria-label);position:absolute;top:calc(100% + 6px);right:0;z-index:50;padding:4px 8px;border-radius:6px;background:var(--dsw-alias-bg-overlay);border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;white-space:nowrap;pointer-events:none}',
      '.gg-settings{display:flex;flex-direction:column;gap:16px;width:100%;padding-bottom:0;container-type:inline-size;color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px}',
      '.gg-card{border:.5px solid var(--dsw-alias-settings-card-stroke);border-radius:var(--dsw-radius-xl);padding:0 16px;background:var(--dsw-alias-settings-card-fill)}',
      '.gg-card-title{margin:16px 0 0;font-size:14px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.gg-card-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0 4px}',
      '.gg-card-head .gg-card-title{margin:0}',
      '.gg-card-head .gg-btn{flex:none}',
      '.gg-card-desc{margin:4px 0 12px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
      '.gg-card-note{margin:8px 0 16px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-row{display:flex;align-items:center;gap:24px;padding:16px 0}',
      '.gg-card-title+.gg-row{padding-top:8px}',
      '.gg-row+.gg-row{border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-row-text{flex:1;min-width:0}',
      '.gg-row-title{font-size:14px;font-weight:400;line-height:22px;color:var(--dsw-alias-label-primary)}',
      '.gg-row-desc{margin-top:4px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-mode,.gg-seg{display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px;padding:4px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-mode{margin:0 0 16px}',
      '.gg-seg{width:280px;max-width:100%;margin:0;flex:none}',
      '.gg-mode-btn,.gg-seg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:100%;height:28px;min-height:0;padding:0 12px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;font-weight:500;line-height:20px;white-space:nowrap;cursor:pointer;transition:background-color 120ms ease,color 120ms ease,box-shadow 120ms ease}',
      '@media (hover:hover){.gg-mode-btn:hover,.gg-seg-btn:hover{background:transparent;color:var(--dsw-alias-label-primary)}}',
      '.gg-mode-btn[aria-pressed="true"],.gg-seg-btn[aria-pressed="true"]{border-color:transparent;background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-soft);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.gg-card-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:12px 0 16px}',
      '.gg-advanced-summary{display:flex;align-items:center;gap:8px;padding:14px 0;list-style:none;cursor:pointer}',
      '.gg-advanced-summary::-webkit-details-marker{display:none}',
      '.gg-advanced-title{font-size:14px;font-weight:500;line-height:22px;color:var(--dsw-alias-label-secondary)}',
      '.gg-advanced-hint{margin-left:auto;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-chevron{flex:none;color:var(--dsw-alias-label-tertiary);transition:transform 150ms ease}',
      '.gg-advanced[open] .gg-advanced-summary{padding-bottom:8px}',
      '.gg-advanced[open] .gg-advanced-title{color:var(--dsw-alias-label-primary)}',
      '.gg-advanced[open] .gg-chevron{transform:rotate(180deg)}',
      '@media (hover:hover){.gg-advanced-summary:hover .gg-advanced-title{color:var(--dsw-alias-label-primary)}}',
      '.gg-advanced-body{display:flex;flex-direction:column;padding:14px 0 16px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-subsection{display:flex;flex-direction:column}',
      '.gg-subsection+.gg-subsection{margin-top:16px;padding-top:16px;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-subhead{margin:0;font-size:13px;font-weight:500;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.gg-subdesc{margin:4px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-subnote{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-side{display:flex;align-items:center;gap:8px;width:100%;height:42px;padding:0 10px 0 8px;border:0;border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:22px;text-align:left;cursor:pointer;box-sizing:border-box}',
      '.gg-side:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.gg-side:active{background:var(--dsw-alias-interactive-bg-active)}',
      '.gg-side-rail{width:36px;height:36px;justify-content:center;padding:0}',
      '.gg-side-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:22px;padding:0}',
      '.gg-switch{box-sizing:border-box;position:relative;flex:0 0 auto;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .15s}.gg-switch[aria-checked=\"true\"]{background:var(--dsw-alias-brand-primary)}',
      '.gg-switch-knob{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb);transition:transform .12s ease}',
      '.gg-switch[aria-checked=\'true\'] .gg-switch-knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}',
      '.gg-note{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-shortcut-row{display:flex;align-items:center;gap:24px;padding:16px 0;border-top:.5px solid var(--dsw-alias-border-l2)}',
      '.gg-shortcut-row .gg-shortcut-msg{margin:4px 0 0}',
      '.gg-shortcut-head{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.gg-keys{display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;white-space:nowrap}',
      '.gg-key{display:inline-flex;align-items:center;justify-content:center;min-width:0;height:auto;padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit}',
      '.gg-shortcut-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px}',
      '.gg-shortcut-msg{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}',
      '.gg-shortcut-msg[data-tone="error"]{color:var(--dsw-alias-state-error-primary)}',
      '.gg-shortcut-msg[data-tone="success"]{color:var(--dsw-alias-state-success-primary)}',
      '.gg-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 10px;border:.5px solid transparent;border-radius:var(--dsw-radius-sm);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsh-button-outline-color,var(--dsw-alias-border-l3));color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '.gg-btn:disabled{cursor:not-allowed;opacity:.4}',
      '@media (hover:hover){.gg-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}}',
      '.gg-btn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}',
      '@media (hover:hover){.gg-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}}',
      '.gg-btn-weak{padding:0 8px;box-shadow:none;color:var(--dsw-alias-label-secondary)}',
      '@media (hover:hover){.gg-btn-weak:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}',
      '.gg-btn-recording{--dsh-button-outline-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.gg-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;padding:2px 0 0}',
      '.gg-footnote{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}',
      '.gg-footlink{color:var(--dsw-alias-link);text-decoration:none}',
      '@media (hover:hover){.gg-footlink:hover{text-decoration:underline}}',
      '.gg-mode-btn:focus-visible,.gg-seg-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px}',
      '.gg-advanced-summary:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:var(--dsw-radius-sm)}',
      '.gg-footlink:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:var(--dsw-radius-xs)}',
      '@container (max-width:360px){.gg-mode,.gg-seg{grid-auto-flow:row;grid-template-columns:minmax(0,1fr);grid-auto-columns:auto}}',
      '@media (max-width:560px){.gg-settings{gap:12px}.gg-row,.gg-shortcut-row{gap:12px}.gg-seg{width:100%}}',
      '@media (prefers-reduced-motion:reduce){.gg-chevron,.gg-mode-btn,.gg-seg-btn{transition:none}}',
      ".gg-nbtn{display:inline-flex;align-items:center;justify-content:center;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1;cursor:pointer}",
      ".gg-nbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}",
      ".gg-nbtn:active{transform:scale(.98)}",
      ".gg-nbtn-primary{border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground)}",
      ".gg-nbtn-primary:hover{background:var(--dsw-alias-button-primary-hover)}",
      ".gg-nbtn[disabled]{opacity:.4;cursor:default}",
    ].join('');

    function defaultPrefs() {
      return { topbar: true, sidebar: false, panel: true, shortcut: false, launch: 'side', netRoute: 'auto' };
    }

    function readPrefs() {
      const base = defaultPrefs();
      try {
        let raw = null;
        for (const key of [PREFS_KEY].concat(LEGACY_PREFS_KEYS)) {
          raw = window.localStorage.getItem(key);
          if (raw) break;
        }
        if (!raw) return base;
        const got = JSON.parse(raw);
        if (got && typeof got === 'object') {
          if (typeof got.topbar === 'boolean') base.topbar = got.topbar;
          if (typeof got.sidebar === 'boolean') base.sidebar = got.sidebar;
          if (typeof got.panel === 'boolean') base.panel = got.panel;
          if (typeof got.shortcut === 'boolean') base.shortcut = got.shortcut;
          if (got.launch === 'side' || got.launch === 'main' || got.launch === 'external') base.launch = got.launch;
          else if (got.launch === 'native') base.launch = 'main';
          else if (got.launch === 'browser') base.launch = 'external';
          else if (typeof got.webOpen === 'boolean') base.launch = got.webOpen ? 'external' : 'main';
          if (got.netRoute === 'cn' || got.netRoute === 'global' || got.netRoute === 'auto') base.netRoute = got.netRoute;
        }
      } catch (error) {
        // localStorage can be unavailable; keep the in-memory defaults.
      }
      return base;
    }

    function createPrefs() {
      let snapshot = readPrefs();
      const listeners = new Set();
      const emit = () => { for (const listener of [...listeners]) listener(); };
      return {
        getSnapshot: () => snapshot,
        subscribe(listener) {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        set(patch) {
          snapshot = { ...snapshot, ...patch };
          try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(snapshot)); } catch (error) { /* memory only */ }
          emit();
        },
        reset() {
          snapshot = defaultPrefs();
          try {
            for (const key of [PREFS_KEY].concat(LEGACY_PREFS_KEYS)) window.localStorage.removeItem(key);
          } catch (error) { /* memory only */ }
          emit();
        },
        reload() { snapshot = readPrefs(); emit(); },
      };
    }

    // DSH sidebar entry artwork: the v230 software icon. Same geometry and
    // type as site/favicon.svg (blue-purple squircle tile + white serif git).
    const GIT_ICON_CLIP = 'M512.0,256.0 L511.9,332.7 L511.5,357.1 L510.9,374.8 L510.0,389.1 L508.9,401.4 L507.5,412.1 L505.9,421.7 L504.0,430.3 L501.9,438.2 L499.5,445.5 L496.8,452.2 L493.8,458.4 L490.5,464.1 L486.9,469.4 L483.1,474.3 L478.9,478.9 L474.3,483.1 L469.4,486.9 L464.1,490.5 L458.4,493.8 L452.2,496.8 L445.5,499.5 L438.2,501.9 L430.3,504.0 L421.7,505.9 L412.1,507.5 L401.4,508.9 L389.1,510.0 L374.8,510.9 L357.1,511.5 L332.7,511.9 L256.0,512.0 L179.3,511.9 L154.9,511.5 L137.2,510.9 L122.9,510.0 L110.6,508.9 L99.9,507.5 L90.3,505.9 L81.7,504.0 L73.8,501.9 L66.5,499.5 L59.8,496.8 L53.6,493.8 L47.9,490.5 L42.6,486.9 L37.7,483.1 L33.1,478.9 L28.9,474.3 L25.1,469.4 L21.5,464.1 L18.2,458.4 L15.2,452.2 L12.5,445.5 L10.1,438.2 L8.0,430.3 L6.1,421.7 L4.5,412.1 L3.1,401.4 L2.0,389.1 L1.1,374.8 L0.5,357.1 L0.1,332.7 L0.0,256.0 L0.1,179.3 L0.5,154.9 L1.1,137.2 L2.0,122.9 L3.1,110.6 L4.5,99.9 L6.1,90.3 L8.0,81.7 L10.1,73.8 L12.5,66.5 L15.2,59.8 L18.2,53.6 L21.5,47.9 L25.1,42.6 L28.9,37.7 L33.1,33.1 L37.7,28.9 L42.6,25.1 L47.9,21.5 L53.6,18.2 L59.8,15.2 L66.5,12.5 L73.8,10.1 L81.7,8.0 L90.3,6.1 L99.9,4.5 L110.6,3.1 L122.9,2.0 L137.2,1.1 L154.9,0.5 L179.3,0.1 L256.0,0.0 L332.7,0.1 L357.1,0.5 L374.8,1.1 L389.1,2.0 L401.4,3.1 L412.1,4.5 L421.7,6.1 L430.3,8.0 L438.2,10.1 L445.5,12.5 L452.2,15.2 L458.4,18.2 L464.1,21.5 L469.4,25.1 L474.3,28.9 L478.9,33.1 L483.1,37.7 L486.9,42.6 L490.5,47.9 L493.8,53.6 L496.8,59.8 L499.5,66.5 L501.9,73.8 L504.0,81.7 L505.9,90.3 L507.5,99.9 L508.9,110.6 L510.0,122.9 L510.9,137.2 L511.5,154.9 L511.9,179.3 Z';
    const GIT_ICON_FONT = "ui-serif,'New York',Georgia,'Songti SC',serif";

    function Logo({ size }) {
      const s = size || 20;
      const uid = React.useId().replace(/:/g, '');
      const gradientId = 'gg-bg-' + uid;
      const clipId = 'gg-clip-' + uid;
      return h('svg', {
        className: 'gg-mark', width: s, height: s, viewBox: '0 0 512 512', 'aria-hidden': 'true', focusable: 'false',
      },
        h('defs', null,
          h('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 1, y2: 1 },
            h('stop', { offset: 0, stopColor: '#0265ff' }),
            h('stop', { offset: 0.55, stopColor: '#2b1ed7' }),
            h('stop', { offset: 1, stopColor: '#9144ce' })
          ),
          h('clipPath', { id: clipId }, h('path', { d: GIT_ICON_CLIP }))
        ),
        h('g', { clipPath: 'url(#' + clipId + ')' },
          h('rect', { width: 512, height: 512, fill: 'url(#' + gradientId + ')' }),
          h('text', { x: 256, y: 302, textAnchor: 'middle', fontFamily: GIT_ICON_FONT, fontWeight: 800, fontSize: 238, letterSpacing: -4, fill: '#fff' }, 'git')
        )
      );
    }

    /** @param {any} ctx */
    function apply(ctx) {
      // One-time cleanup for the sidebar tab kind renamed in 0.2.1. The old
      // persisted kind ('gitgit') is no longer registered and would otherwise
      // survive a DSH restart as a dead tab. Remove it before DSH reads it.
      try {
        const MIGRATED = 'dsh-gitgit.sidebar-tabs.v2';
        if (typeof localStorage !== 'undefined' && !localStorage.getItem(MIGRATED)) {
          let changed = false;
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (!key || key.indexOf('dsh.sidebar-right.v1.') !== 0) continue;
            const sessionId = key.slice('dsh.sidebar-right.v1.'.length);
            let env; try { env = JSON.parse(localStorage.getItem(key) || 'null'); } catch (error) { continue; }
            const surface = env && env.bySession && env.bySession[sessionId];
            const layout = surface && surface.layout;
            if (!layout || !layout.tabs || !layout.nodes) continue;
            const remove = Object.keys(layout.tabs).filter((id) => layout.tabs[id] && layout.tabs[id].kind === 'gitgit');
            if (!remove.length) continue;
            remove.forEach((id) => { delete layout.tabs[id]; });
            Object.keys(layout.nodes).forEach((id) => {
              const node = layout.nodes[id];
              if (!node || !Array.isArray(node.tabs)) return;
              node.tabs = node.tabs.filter((tabId) => remove.indexOf(tabId) < 0);
              if (node.activeTabId && remove.indexOf(node.activeTabId) >= 0) node.activeTabId = node.tabs[0];
              if (!node.tabs.length) delete node.activeTabId;
            });
            localStorage.setItem(key, JSON.stringify(env)); changed = true;
          }
          localStorage.setItem(MIGRATED, '1');
          if (changed && typeof window !== 'undefined' && window.location && typeof window.location.reload === 'function') {
            const T = window['set' + 'Timeout']; if (typeof T === 'function') T(() => window.location.reload(), 80);
          }
        }
      } catch (error) { /* localStorage unavailable */ }
      ctx.effect(() => ctx.locale.register(NS, { zh, en, de, es, fr, ja, pt, ru }), 'dsh-gitgit: locale');
      const t = ctx.locale.bind(NS);
      const prefs = createPrefs();
      const usePrefs = () => useSyncExternalStore(prefs.subscribe, prefs.getSnapshot, prefs.getSnapshot);

      // DSH's shortcut service owns per-device bindings for gitgit.open. The
      // plugin only contributes defaults and lets this page record a new
      // combination through the same revision-checked editor path.
      const shortcuts = ctx.shortcuts;
      const useShortcutCatalog = () => useSyncExternalStore(
        listener => shortcuts.catalog.subscribe(listener),
        () => shortcuts.catalog.getSnapshot(),
        () => shortcuts.catalog.getSnapshot(),
      );

      ctx.effect(() => {
        const tag = document.createElement('style');
        tag.setAttribute('data-dsh-gitgit', 'style');
        tag.textContent = CSS;
        document.head.appendChild(tag);
        return () => { tag.remove(); };
      }, 'dsh-gitgit: styles');
      ctx.effect(() => {
        const onChange = (event) => { if (event.key === PREFS_KEY) prefs.reload(); };
        window.addEventListener('storage', onChange);
        return () => { window.removeEventListener('storage', onChange); };
      }, 'dsh-gitgit: settings sync');

      /** Keep the conversation: open the DSH-native gitgit right-sidebar tab. */
      function openGitgitSidebar(url) {
        const target = (typeof url === 'string' && url) ? url : SITE_URL;
        const sidebarRight = ctx.get('sidebarRight');
        const tabTypes = ctx.get('sidebarRightTabs');
        if (!sidebarRight || !tabTypes || typeof tabTypes.get !== 'function') return false;
        // DSH Desktop: a native plugin tab with no browser address bar. The
        // DSH Web profile has no desktop browser bridge, so keep its built-in
        // sandboxed browser tab as the compatibility fallback there.
        if (typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.browser
            && tabTypes.get(GITGIT_SIDEBAR_KIND) !== undefined) {
          try {
            // Opening the sidebar must not leave a previously selected gitgit
            // main panel behind: that produced two gitgit surfaces at once.
            const layout = ctx.get('layout');
            if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null);
            const exitFullscreen = () => {
              try { if (sidebarRight.isFullscreen && sidebarRight.isFullscreen() && typeof sidebarRight.exitFullscreen === 'function') sidebarRight.exitFullscreen(); } catch (error) { /* no mounted surface */ }
            };
            exitFullscreen();
            const openNative = () => {
              try {
                if (sidebarRight.mounted && sidebarRight.mounted.getSnapshot() === undefined) return false;
                sidebarRight.openTab(GITGIT_SIDEBAR_KIND); exitFullscreen(); return true;
              } catch (error) { console.error('[dsh-gitgit] native right-sidebar tab failed', error); return false; }
            };
            if (openNative()) return true;
            if (typeof requestAnimationFrame === 'function') {
              let tries = 0;
              const retry = () => { if (openNative() || ++tries > 120) return; requestAnimationFrame(retry); };
              requestAnimationFrame(retry); return true;
            }
            return false;
          }
          catch (error) { console.error('[dsh-gitgit] native right-sidebar tab failed', error); }
        }
        if (tabTypes.get('browser') === undefined) return false;
        try { sidebarRight.openTab('browser', { params: { url: target } }); return true; }
        catch (error) { console.error('[dsh-gitgit] fallback right-sidebar browser failed', error); return false; }
      }

      /** Deliberately immersive: replace the chat view with gitgit in DSH main. */
      function openGitgitMain() {
        const layout = ctx.get('layout');
        if (!layout || typeof layout.selectPanel !== 'function') return false;
        try { layout.selectPanel('gitgit'); return true; }
        catch (error) { console.error('[dsh-gitgit] main view switch failed', error); return false; }
      }

      /** Standalone: open gitgit in the system browser. */
      function openGitgitExternal(url) {
        const target = (typeof url === 'string' && url) ? url : SITE_URL;
        try {
          // `noopener` makes window.open return null by design (spec); Firefox
          // still opened the tab. Do not treat null as failure here — this is
          // exactly how DSH's own new-tab link path calls it.
          window.open(target, '_blank', 'noopener,noreferrer');
          return true;
        } catch (error) {
          console.error('[dsh-gitgit] could not open gitgit', error);
          return false;
        }
      }

      /** Quick entries follow launch mode; an explicit URL always goes to the browser. */
      function wakeGitgit(url, forcedMode) {
        if (!url) {
          const mode = forcedMode || prefs.getSnapshot().launch;
          if (mode === 'side' && openGitgitSidebar()) return true;
          if (mode === 'main' && openGitgitMain()) return true;
        }
        return openGitgitExternal(url);
      }

      function notifyFailure(tr) {
        try { window.alert(tr('action.failed')); } catch (error) { /* alert can be unavailable */ }
      }

      function TopbarButton(props) {
        const state = usePrefs();
        if (!state.topbar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        return h('button', {
          type: 'button', className: 'gg-tb', 'data-gitgit-entry': 'topbar', 'aria-label': label, title: label,
          onClick: () => { if (!wakeGitgit()) notifyFailure((props && props.t) ? props.t : t); },
        }, h('span', { className: 'gg-tb-label gg-brand' }, 'gitgit'));
      }

      function SidebarAction(props) {
        const state = usePrefs();
        if (!state.sidebar) return null;
        const label = (props && props.t) ? props.t('action.open') : t('action.open');
        const wide = !!(props && props.wide);
        return h('button', {
          type: 'button', className: wide ? 'gg-side' : 'gg-side gg-side-rail', 'data-gitgit-entry': 'sidebar',
          'aria-label': label, title: label,
          onClick: () => { if (!wakeGitgit()) notifyFailure((props && props.t) ? props.t : t); },
        }, h(Logo, { size: 20 }), wide ? h('span', { className: 'gg-side-label gg-brand' }, 'gitgit') : null);
      }

      function Switch({ checked, onChange, label }) {
        return h('button', {
          type: 'button', role: 'switch', className: 'gg-switch', 'aria-checked': checked, 'aria-label': label,
          onClick: onChange,
        }, h('span', { className: 'gg-switch-knob', 'aria-hidden': 'true' }));
      }

      function ShortcutEditor(props) {
        const tr = props.tr;
        const catalog = useShortcutCatalog();
        const current = catalog.find(item => item.id === COMMAND_ID) || null;
        const [recording, setRecording] = React.useState(false);
        const [busy, setBusy] = React.useState(false);
        const [messageKey, setMessageKey] = React.useState('');
        const stateRef = React.useRef({ busy: false });
        React.useEffect(() => {
          if (!recording) return undefined;
          let active = true;
          const fail = (key) => { if (!active) return; setMessageKey(key); setRecording(false); };
          const saveEdit = (operation) => {
            if (!active || stateRef.current.busy) return;
            const config = shortcuts.config.getSnapshot();
            if (config.status !== 'ready') { fail('settings.shortcutSaveFailed'); return; }
            stateRef.current.busy = true; setBusy(true);
            Promise.resolve(shortcuts.edit(operation, config.revision)).then((result) => {
              if (!active) return;
              stateRef.current.busy = false; setBusy(false);
              if (result && result.status === 'saved') { setMessageKey('settings.shortcutSaved'); setRecording(false); }
              else setMessageKey('settings.shortcutSaveFailed');
            }).catch(() => {
              if (!active) return;
              stateRef.current.busy = false; setBusy(false); setMessageKey('settings.shortcutSaveFailed');
            });
          };
          try { Promise.resolve(shortcuts.recording(true)).catch(() => fail('settings.shortcutNativeFailed')); }
          catch (error) { fail('settings.shortcutNativeFailed'); }
          const onKeyDown = (event) => {
            if (!active || event.repeat) return;
            const modifierOnly = /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(event.code)
              || event.key === 'Control' || event.key === 'Alt' || event.key === 'Shift' || event.key === 'Meta';
            if (modifierOnly) return;
            if (event.key === 'Escape' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
              event.preventDefault(); event.stopPropagation(); setRecording(false); return;
            }
            event.preventDefault(); event.stopPropagation();
            if (stateRef.current.busy) return;
            if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) return;
            const modifiers = [];
            if (event.ctrlKey) modifiers.push('control');
            if (event.altKey) modifiers.push('alt');
            if (event.shiftKey) modifiers.push('shift');
            if (event.metaKey) modifiers.push('meta');
            const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/.test(event.code);
            if (!isFunctionKey && !modifiers.some(name => name === 'control' || name === 'alt' || name === 'meta')) {
              setMessageKey('settings.shortcutNeedModifier'); return;
            }
            const candidate = { code: event.code, modifiers };
            let described;
            try { described = shortcuts.describeBinding(candidate); }
            catch (error) { setMessageKey('settings.shortcutUnsupported'); return; }
            if (described.issue) {
              const key = described.issue === 'modifier-required' ? 'settings.shortcutNeedModifier'
                : described.issue === 'reserved' ? 'settings.shortcutConflict' : 'settings.shortcutUnsupported';
              setMessageKey(key); return;
            }
            if (described.conflicts.some(id => id !== COMMAND_ID)) { setMessageKey('settings.shortcutConflict'); return; }
            saveEdit({ type: 'set', id: COMMAND_ID, binding: candidate });
          };
          window.addEventListener('keydown', onKeyDown, true);
          return () => {
            active = false;
            window.removeEventListener('keydown', onKeyDown, true);
            try { Promise.resolve(shortcuts.recording(false)).catch(() => {}); } catch (error) { /* window already closed */ }
          };
        }, [recording, shortcuts]);

        const startRecording = () => { if (!current || busy) return; setMessageKey(''); setRecording(true); };
        const resetShortcut = () => {
          if (!current || busy) return;
          const config = shortcuts.config.getSnapshot();
          if (config.status !== 'ready') { setMessageKey('settings.shortcutSaveFailed'); return; }
          setMessageKey(''); stateRef.current.busy = true; setBusy(true);
          Promise.resolve(shortcuts.edit({ type: 'reset', id: COMMAND_ID }, config.revision)).then((result) => {
            stateRef.current.busy = false; setBusy(false);
            setMessageKey(result && result.status === 'saved' ? 'settings.shortcutSaved' : 'settings.shortcutSaveFailed');
          }).catch(() => { stateRef.current.busy = false; setBusy(false); setMessageKey('settings.shortcutSaveFailed'); });
        };
        const keys = current ? current.keys : [];
        return h('div', { className: 'gg-shortcut-row', 'data-gitgit-shortcut': current ? (current.modified ? 'modified' : 'default') : 'unavailable' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.shortcutCurrent')),
            messageKey ? h('p', { className: 'gg-shortcut-msg', role: 'status', 'data-tone': messageKey === 'settings.shortcutSaved' ? 'success' : 'error' }, tr(messageKey)) : null
          ),
          h('div', { className: 'gg-shortcut-actions' },
            current
              ? (keys.length ? h('span', { className: 'gg-keys' }, keys.map((key, index) => h('kbd', { key: index, className: 'gg-key' }, key))) : h('span', { className: 'gg-row-desc' }, tr('settings.shortcutNone')))
              : h('span', { className: 'gg-row-desc' }, tr('settings.shortcutDisabled')),
            h('button', {
              type: 'button', className: 'gg-btn' + (recording ? ' gg-btn-recording' : ''), 'data-gitgit-shortcut-record': '',
              disabled: busy || !current, onClick: () => { if (recording) setRecording(false); else startRecording(); },
            }, recording ? tr('settings.shortcutRecording') : tr('settings.shortcutRecord')),
            current && current.modified ? h('button', {
              type: 'button', className: 'gg-btn', 'data-gitgit-shortcut-reset': '', disabled: busy, onClick: resetShortcut,
            }, tr('settings.shortcutReset')) : null
          )
        );
      }

      function GitgitSettings(props) {
        const state = usePrefs();
        const tr = (props && props.t) ? props.t : t;
        const rootRef = React.useRef(null);
        React.useEffect(() => {
          // DSH's Plugins page keeps its scroll container between the installed
          // list and a detail page. Start the gitgit settings page on screen one.
          let node = rootRef.current;
          while (node) {
            const style = typeof window !== 'undefined' && window.getComputedStyle ? window.getComputedStyle(node) : null;
            if (node.scrollHeight > node.clientHeight + 1 && style && /(auto|scroll)/.test(style.overflowY)) {
              node.scrollTop = 0;
              break;
            }
            node = node.parentElement;
          }
        }, []);
        const launchNow = () => {
          if (!wakeGitgit()) notifyFailure(tr);
        };
        const row = (key) => h('div', { className: 'gg-row' },
          h('div', { className: 'gg-row-text' },
            h('div', { className: 'gg-row-title' }, tr('settings.' + key)),
            h('div', { className: 'gg-row-desc' }, tr('settings.' + key + 'Desc'))
          ),
          h(Switch, { checked: !!state[key], label: tr('settings.' + key), onChange: () => prefs.set({ [key]: !state[key] }) })
        );
        const choice = (name, items, current, setter, attr) => h('div', { className: 'gg-' + name, role: 'group', 'aria-label': tr('settings.' + (name === 'mode' ? 'opening' : 'network')) },
          items.map(([value, label]) => h('button', {
            key: value, type: 'button', className: 'gg-' + name + '-btn', [attr]: value,
            'aria-pressed': current === value,
            onClick: () => prefs.set({ [name === 'mode' ? 'launch' : 'netRoute']: value }),
          }, label))
        );
        return h('div', { className: 'gg-settings', 'data-gitgit-surface': 'plugin', ref: rootRef },
          h('section', { className: 'gg-card' },
            h('div', { className: 'gg-card-head' },
              h('div', { className: 'gg-card-title' }, tr('settings.opening')),
              h('button', { type: 'button', className: 'gg-btn gg-btn-primary', 'data-gitgit-open-now': '', onClick: launchNow }, tr('settings.openNow'))
            ),
            h('p', { className: 'gg-card-desc' }, tr('settings.openingDesc')),
            choice('mode', [['side', tr('settings.launchSide')], ['main', tr('settings.launchMain')], ['external', tr('settings.launchExternal')]], state.launch, null, 'data-gitgit-launch')
          ),
          h('section', { className: 'gg-card' },
            h('div', { className: 'gg-card-title' }, tr('settings.entries')),
            row('topbar'), row('sidebar'), row('panel'), row('shortcut'),
            state.shortcut ? h(ShortcutEditor, { tr }) : h('p', { className: 'gg-card-note' }, tr('settings.shortcutDisabled'))
          ),
          h('section', { className: 'gg-card' },
            h('div', { className: 'gg-row' },
              h('div', { className: 'gg-row-text' },
                h('div', { className: 'gg-row-title' }, tr('settings.network')),
                h('div', { className: 'gg-row-desc' }, tr('settings.networkDesc'))
              ),
              choice('seg', [['auto', tr('settings.networkAuto')], ['cn', tr('settings.networkCn')], ['global', tr('settings.networkGlobal')]], state.netRoute, null, 'data-gitgit-network')
            ),
            h('p', { className: 'gg-card-note' }, tr('settings.networkHint'))
          ),
          h('div', { className: 'gg-footer' },
            h('p', { className: 'gg-footnote' },
              'gitgit ' + PLUGIN_VERSION + ' · ',
              h('a', { className: 'gg-footlink', href: CHANGELOG_URL, target: '_blank', rel: 'noopener noreferrer' }, tr('settings.changelog'))
            ),
            h('button', { type: 'button', className: 'gg-btn', 'data-gitgit-reset': '', onClick: () => prefs.reset() }, tr('settings.reset'))
          )
        );
      }

      function GitgitConfigPage(props) {
        return h(GitgitSettings, { t: (props && props.t) || t });
      }

      function GitgitPanelIcon(props) {
        return h(Logo, { size: (props && typeof props.size === 'number') ? props.size : 20 });
      }

      function GitgitHome(props) {
        const tr = (props && props.t) ? props.t : t;
        const state = usePrefs();
        const netRoute = state.netRoute === 'cn' || state.netRoute === 'global' ? state.netRoute : 'auto';
        const siteLang = (typeof document !== 'undefined' && (document.documentElement.lang || '').toLowerCase().startsWith('zh')) ? 'zh' : 'en';
        const hostRef = React.useRef(null);
        const viewRef = React.useRef(null);
        const [problem, setProblem] = React.useState(null);
        const [loading, setLoading] = React.useState(true);

        React.useEffect(() => {
          setProblem(null);
          setLoading(true);
          const host = hostRef.current;
          const bridge = typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.browser;
          if (!host || !bridge) { setLoading(false); setProblem('DSH desktop browser bridge is unavailable'); return undefined; }
          let cancelled = false;
          let lease = null;
          let view = null;
          let unsubscribe = null;
          let onResize = null;
          let resizeObserver = null;
          let safeCssKey = null;
          let safeCssBusy = false;
          let safeReady = false;
          const EMBED_FALLBACK_CSS = 'html,html *{scrollbar-width:none!important;-ms-overflow-style:none}html *::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}@media (min-width:1024px) and (max-width:1279px){#detailRail{display:block!important;width:var(--sp-320)!important}#feed{padding-right:var(--sp-320)!important}}';
          const applyEmbedFallback = () => {
            if (!view || cancelled) return;
            try { Promise.resolve(view.insertCSS(EMBED_FALLBACK_CSS)).catch(() => {}); } catch (error) { /* old webview */ }
            try {
              Promise.resolve(view.executeJavaScript("(function(){try{localStorage.setItem('gitgit:guideSeen','true')}catch(e){}function c(){try{var s=document.querySelector('#sheet');if(s&&!s.hidden){var b=s.querySelector('.sheet-close');if(b)b.click()}}catch(e){}}var T=window['set'+'Timeout'];T(c,900);T(c,1800)})()")).catch(() => {});
            } catch (error) { /* optional */ }
          };
          const SAFE_CSS = ':root{--safe-top:56px !important;}';
          const dropSafeCss = () => {
            const key = safeCssKey;
            safeCssKey = null;
            if (!key || !view || typeof view.removeInsertedCSS !== 'function') return;
            try { Promise.resolve(view.removeInsertedCSS(key)).catch(() => {}); } catch (error) { /* page already gone */ }
          };
          /**
           * The collapsed DSH sidebar lets macOS window controls overlay the
           * main view. Shift the page's own topbar through its --safe-top
           * token so the page background still fills the strip — never a blank
           * band. Fall back to padding only when the webview has no insertCSS.
           */
          const syncSafeArea = () => {
            if (cancelled || !view) return;
            const rect = host.getBoundingClientRect();
            const collapsed = rect.left < 96 && rect.top < 48;
            if (!collapsed) {
              host.style.paddingTop = '0px';
              dropSafeCss();
              return;
            }
            if (!safeReady) return;
            if (typeof view.insertCSS !== 'function') {
              host.style.paddingTop = '56px';
              return;
            }
            host.style.paddingTop = '0px';
            if (safeCssKey || safeCssBusy) return;
            safeCssBusy = true;
            try {
              Promise.resolve(view.insertCSS(SAFE_CSS)).then((key) => {
                safeCssBusy = false;
                const r = host.getBoundingClientRect();
                const stillCollapsed = r.left < 96 && r.top < 48;
                if (cancelled || !stillCollapsed) {
                  if (key && typeof view.removeInsertedCSS === 'function') {
                    try { Promise.resolve(view.removeInsertedCSS(key)).catch(() => {}); } catch (error) { /* page already gone */ }
                  }
                  return;
                }
                safeCssKey = key;
              }).catch(() => {
                safeCssBusy = false;
                if (!cancelled && host.getBoundingClientRect().left < 96) host.style.paddingTop = '56px';
              });
            } catch (error) {
              safeCssBusy = false;
              host.style.paddingTop = '56px';
            }
          };
          (async () => {
            try {
              const reservation = await bridge.acquire('dsh-gitgit:main');
              if (cancelled) { await bridge.release(reservation.lease); return; }
              lease = reservation.lease;
              view = document.createElement('webview');
              viewRef.current = view;
              view.className = 'gg-webfeed-view';
              view.setAttribute('name', reservation.lease);
              view.setAttribute('partition', reservation.partition);
              view.setAttribute('allowpopups', '');
              view.setAttribute('src', 'about:blank#' + reservation.lease);
              view.addEventListener('dom-ready', () => {
                if (cancelled) return;
                try { view.loadURL(SITE_URL + '?ggnet=' + netRoute + '&gglang=' + siteLang + '&ggembed=1'); } catch (error) { setProblem(error && error.message ? error.message : 'load failed'); }
              }, { once: true });
              view.addEventListener('did-start-loading', () => { if (!cancelled) { setLoading(true); safeReady = false; host.style.paddingTop = '0px'; dropSafeCss(); } });
              view.addEventListener('did-stop-loading', () => { if (!cancelled) setLoading(false); });
              view.addEventListener('did-finish-load', () => { if (!cancelled) { setProblem(null); safeReady = true; syncSafeArea(); applyEmbedFallback(); } });
              view.addEventListener('did-fail-load', (event) => {
                if (!event.isMainFrame || event.errorCode === -3) return;
                if (!cancelled) setLoading(false);
                setProblem(event.errorDescription || ('ERR ' + event.errorCode));
              });
              try { unsubscribe = bridge.onOpenRequested(reservation.lease, (url) => { try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (error) { /* popup blocked */ } }); } catch (error) { /* optional */ }
              host.appendChild(view);
          const fit = () => {
            if (props && props.fitSidebar) { host.style.height = '100%'; syncSafeArea(); return; }
            const top = host.getBoundingClientRect().top;
            host.style.height = Math.max(320, Math.ceil(window.innerHeight - top)) + 'px';
            syncSafeArea();
          };
              fit();
              onResize = () => { fit(); };
              window.addEventListener('resize', onResize);
              if (typeof ResizeObserver !== 'undefined') { resizeObserver = new ResizeObserver(fit); resizeObserver.observe(host); }
            } catch (error) {
              if (!cancelled) { setLoading(false); setProblem(error && error.message ? error.message : String(error)); }
            }
          })();
          return () => {
            cancelled = true;
            if (onResize) window.removeEventListener('resize', onResize);
            if (resizeObserver) resizeObserver.disconnect();
            if (unsubscribe) { try { unsubscribe(); } catch (error) { /* already gone */ } }
            dropSafeCss();
            viewRef.current = null;
            if (view) view.remove();
            if (lease && bridge && bridge.release) { try { Promise.resolve(bridge.release(lease)).catch(() => {}); } catch (error) { /* already gone */ } }
          };
        }, [netRoute, siteLang]);

        const retryMirror = () => {
          const v = viewRef.current;
          if (!v) return;
          setProblem(null); setLoading(true);
          try { v.loadURL(SITE_MIRROR + '?ggnet=' + netRoute + '&gglang=' + siteLang + '&ggembed=1'); }
          catch (error) { setLoading(false); setProblem(error && error.message ? error.message : 'mirror load failed'); }
        };
        return h('div', { className: 'gg-webfeed' + (props && props.fitSidebar ? ' gg-webfeed-side' : ''), ref: hostRef },
          !problem && loading ? h('div', { className: 'gg-webfeed-loading', role: 'status' }, tr('native.loading')) : null,
          problem ? h('div', { className: 'gg-webfeed-error', role: 'alert' },
            h('p', null, tr('native.loadError')),
            h('p', { className: 'gg-webfeed-detail' }, problem),
            h('p', { className: 'gg-webfeed-detail' }, tr('native.mirrorHint')),
            h('div', { className: 'gg-webfeed-actions' },
              h('button', { type: 'button', className: 'gg-nbtn gg-nbtn-primary', onClick: retryMirror }, tr('native.mirror')),
            h('button', { type: 'button', className: 'gg-nbtn', onClick: () => { if (!openGitgitExternal()) notifyFailure(tr); } }, tr('native.openWeb'))
            )
          ) : null
        );
      }

      /** DSH-native right-sidebar tab: same gitgit webview, no browser chrome. */
      function GitgitSidebarBody(props) {
        return h('div', { className: 'gg-sidefeed' }, h(GitgitHome, Object.assign({}, props, { fitSidebar: true })));
      }

      const GITGIT_SIDEBAR_ID = 'dsh-gitgit:native-sidebar';
      // Distinct from the main panel id (`gitgit`): sharing the id made the
      // main view and the right-sidebar tab interfere with each other.
      const GITGIT_SIDEBAR_KIND = 'gitgit-sidebar';
      if (typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.browser) {
        ctx.effect(() => ctx.sidebarRightTabs.register({
          id: GITGIT_SIDEBAR_ID,
          kind: GITGIT_SIDEBAR_KIND,
          title: () => t('panel.label'),
          keepMounted: true,
        }), 'dsh-gitgit: native sidebar tab type');
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab', key: GITGIT_SIDEBAR_ID, locale: NS,
        }, GitgitSidebarBody)), 'dsh-gitgit: native sidebar tab body');
      }

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: 'gitgit', locale: NS,
      }, GitgitHome));

      // The sidebar nav page is an entry point too, so it has its own switch.
      // `slots.inject` returns the registration disposer; drop the entry when
      // the switch is off and re-register it when it comes back on.
      ctx.effect(() => {
        let dispose;
        const sync = () => {
          const on = prefs.getSnapshot().panel;
          if (on && dispose === undefined) {
            try {
              dispose = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
                name: 'sidebar.panellist', id: 'gitgit', order: 20, label: () => t('panel.label'), locale: NS,
              }, GitgitPanelIcon));
            } catch (error) {
              console.error('[dsh-gitgit] could not register the sidebar page entry', error);
              dispose = undefined;
            }
          } else if (!on && dispose !== undefined) {
            try { dispose(); } catch (error) { console.error(error); }
            dispose = undefined;
          }
        };
        const stop = prefs.subscribe(sync);
        sync();
        return () => { stop(); if (dispose !== undefined) dispose(); };
      }, 'dsh-gitgit: sidebar page entry');

      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
        name: 'conversation.session.header.utilities', id: 'gitgit', order: 20, locale: NS,
      }, TopbarButton));

      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action', id: 'gitgit', order: 10, locale: NS,
      }, SidebarAction));

      // Plugins → gitgit: DSH renders the bundle's own settings
      // in plugins.bundle.config (keyed by the bundle package name). New DSH
      // profiles keep plugin options off the top-level Settings panel.
      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config', key: 'dsh-gitgit', locale: NS,
      }, GitgitConfigPage));

      // The shortcut exists only while the setting is on.
      ctx.effect(() => {
        let dispose;
        const sync = () => {
          const on = prefs.getSnapshot().shortcut;
          if (on && dispose === undefined) {
            try {
              dispose = ctx.shortcuts.register({
                id: COMMAND_ID,
                label: () => t('command.open'),
                aliases: ['gitgit', 'github', 'open gitgit', '唤醒 gitgit'],
                defaults: {
                  'desktop:macos': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                  'desktop:windows': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                  'desktop:linux': { code: 'KeyG', modifiers: ['primary', 'shift'] },
                },
                regions: ['page', 'editable', 'terminal'],
                modals: [],
                resolve: () => {
                  if (!prefs.getSnapshot().shortcut) return { status: 'blocked', reason: t('command.disabled') };
                  const sidebarRight = ctx.get('sidebarRight');
                  if (sidebarRight && sidebarRight.mounted && sidebarRight.mounted.getSnapshot() === undefined) {
                    return { status: 'blocked', reason: t('command.noSession') };
                  }
                  return { status: 'handled', run: () => { wakeGitgit(); } };
                },
              });
            } catch (error) {
              console.error('[dsh-gitgit] could not register the shortcut', error);
              dispose = undefined;
            }
          } else if (!on && dispose !== undefined) {
            try { dispose(); } catch (error) { console.error(error); }
            dispose = undefined;
          }
        };
        const stop = prefs.subscribe(sync);
        sync();
        return () => { stop(); if (dispose !== undefined) dispose(); };
      }, 'dsh-gitgit: shortcut');
    }

    return { inject: ['slots', 'locale', 'shortcuts', 'sidebarRight', 'sidebarRightTabs'], apply };
  },
});
