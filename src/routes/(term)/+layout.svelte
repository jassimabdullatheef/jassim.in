<script>
  import { onMount, afterUpdate } from "svelte";
  import { browser } from "$app/environment";
  import { page } from "$app/stores";
  import { goto, afterNavigate } from "$app/navigation";
  import {
    THEMES,
    DEFAULT_THEME,
    currentTheme,
    applyTheme,
  } from "$lib/utils/themes.js";
  import jassimImage from "$lib/images/jassim.jpg";
  import FloatingWindow from "$lib/components/FloatingWindow.svelte";
  import { activePane, dockInsets } from "$lib/utils/panes.js";
  import { lazyLoad } from "$lib/utils/lazyload.js";
  import { arrowNav } from "$lib/utils/arrowNav.js";

  export let data;

  const MUSIC_EMBED_URL =
    "https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/playlists/1867187148&color=%23ff5500&auto_play=false&hide_related=false&show_comments=true&show_user=false&show_reposts=false&show_teaser=true";
  const LIBRARY_PAGE_SIZE = 16;

  const BOOT_LINES = [
    "JSM/OS BIOS v3.0 — (c) jsm.sh",
    "Detecting curiosity............... OK",
    "Mounting ~/projects .............. OK",
    "Mounting ~/blog .................. OK",
    "Loading personality drivers ...... OK",
    "Starting jsh 1.0 ................. OK",
    "",
    "login: guest",
    "Welcome back.",
  ];

  const COMMANDS = [
    "help",
    "home",
    "about",
    "projects",
    "blog",
    "open",
    "library",
    "music",
    "photos",
    "theme",
    "themes",
    "clear",
    "whoami",
    "contact",
    "neofetch",
    "cowsay",
    "sudo",
    "ls",
    "timeblocker",
    "scale_pro",
  ];

  // Each project is a small app that runs inside the terminal at its own URL.
  const PROJECTS = [
    {
      key: "timeblocker",
      name: "timeblocker/",
      title: "Time Blocker",
      desc: "Plan your day by dragging tasks onto a timeline. Set durations, build your schedule visually.",
      href: "/projects/timeblocker",
    },
    {
      key: "scale_pro",
      name: "scale_pro/",
      title: "Scale Pro",
      desc: "Learn and practice scales & modes. Ships with a progressive metronome with customizable settings.",
      href: "/projects/scale_pro",
    },
  ];

  // ── URL ⇄ command mapping ────────────────────────────────────────────
  // Every section lives at a real URL, so it can be linked, reloaded and
  // crawled. Running a command navigates; landing on a URL runs its command.
  const SITE_NAME = "Jassim Abdul Latheef";
  const SECTION_PATHS = {
    home: "/",
    about: "/about",
    projects: "/projects",
    blog: "/blog",
    library: "/library",
    music: "/music",
    photos: "/photography",
  };
  const ALIASES = {
    "./welcome.sh": "home",
    cd: "home",
    whoami: "about",
    work: "projects",
    posts: "blog",
    books: "library",
    photography: "photos",
    read: "open",
    "./timeblocker": "timeblocker",
    "./scale_pro": "scale_pro",
    scalepro: "scale_pro",
  };
  const SEO = {
    "/": {
      title: SITE_NAME,
      description:
        "Personal site of Jassim Abdul Latheef — builder, entrepreneur, co-founder and CTO at Glance Care. Projects, writing, books, music and photography.",
    },
    "/about": {
      title: "About",
      description:
        "About Jassim Abdul Latheef — entrepreneur, co-founder and CTO at Glance Care, who designs and builds products.",
    },
    "/projects": {
      title: "Projects",
      description:
        "Things I built: Time Blocker, a visual daily planner, and Scale Pro, a scale practice tool with a progressive metronome.",
    },
    "/projects/timeblocker": {
      title: "Time Blocker — daily routine planner",
      description:
        "Plan your daily routine by organizing tasks into time blocks: drag tasks onto a timeline, set durations and export to your calendar.",
    },
    "/projects/scale_pro": {
      title: "Scale Pro — music scale practice tool",
      description:
        "A tool for music students to learn and practice scales and modes, with a progressive metronome and customizable settings.",
    },
    "/blog": {
      title: "Blog",
      description:
        "Thoughts on technology, life and various interests — a personal blog of discoveries, experiments and ideas.",
    },
    "/library": {
      title: "Library",
      description:
        "A log of the books I'm currently reading and have read, synced from Goodreads.",
    },
    "/music": {
      title: "Music",
      description:
        "Tracks I've produced while learning and experimenting with digital music production.",
    },
    "/photography": {
      title: "Photography",
      description:
        "Landscape, cityscape, architecture and wildlife photographs taken over the years.",
    },
  };

  const normPath = (pathname) => pathname.replace(/\/+$/, "") || "/";

  function findPost(arg) {
    if (!arg) return undefined;
    return (
      data.posts.find((x) => x.slug === arg) ||
      data.posts.find((x) => x.slug.startsWith(arg))
    );
  }

  function findProject(name) {
    const key = (ALIASES[name] || name || "").replace(/\/$/, "");
    return PROJECTS.find((p) => p.key === key);
  }

  // Path a command lives at, or null when it has no URL of its own.
  function pathForCmd(cmdStr) {
    const parts = cmdStr.trim().split(/\s+/);
    const raw = (parts[0] || "").toLowerCase();
    const cmd = ALIASES[raw] || raw;
    if (cmd === "open") {
      const arg = parts.slice(1).join(" ");
      const proj = findProject(arg);
      if (proj) return proj.href;
      const p = findPost(arg);
      return p ? "/blog/" + p.slug : null;
    }
    return findProject(cmd)?.href ?? SECTION_PATHS[cmd] ?? null;
  }

  // Command that renders a given path.
  function cmdForPath(pathname) {
    const path = normPath(pathname);
    if (path.startsWith("/blog/"))
      return "open " + decodeURIComponent(path.slice(6));
    const proj = PROJECTS.find((p) => p.href === path);
    if (proj) return "./" + proj.key;
    const hit = Object.entries(SECTION_PATHS).find(([, p]) => p === path);
    return hit && hit[0] !== "home" ? hit[0] : "./welcome.sh";
  }

  let theme = null;
  let history = [];
  let inputVal = "";
  let ctxOpen = false,
    ctxX = 0,
    ctxY = 0;
  let booting = false,
    bootN = 0;
  let lastSection = "home";
  let histIdx = -1;
  let cmdLog = [];
  let activeIdx = null;
  let scrollEl, inputEl;
  let pendingScroll = false;
  let bootTimer;
  let sectHint = null;

  let libraryShown = {};
  let libraryFilter = {};
  let bookViewer = null;
  let bookWin = { x: 160, y: 90, width: 380, height: 520 };
  let blogFilter = {};
  let photoAlbumSel = {};
  let photoViewer = null;
  let photoWin = { x: 140, y: 90, width: 640, height: 480 };
  let musicWin = { x: 180, y: 110, width: 420, height: 340 };
  let musicPlayerOpen = false;
  // Project apps run in their own window, sized to use most of the screen.
  let appWin = { x: 8, y: 48, width: 1280, height: 860 };
  let appWinMax = false;
  let appWinFor = null;

  function loadMoreBooks(idx, total) {
    const cur = libraryShown[idx] ?? LIBRARY_PAGE_SIZE;
    libraryShown = {
      ...libraryShown,
      [idx]: Math.min(cur + LIBRARY_PAGE_SIZE, total),
    };
  }
  function loadAllBooks(idx, total) {
    libraryShown = { ...libraryShown, [idx]: total };
  }
  function setLibraryFilter(idx, filter) {
    libraryFilter = { ...libraryFilter, [idx]: filter };
    libraryShown = { ...libraryShown, [idx]: LIBRARY_PAGE_SIZE };
  }
  function filterBooks(books, filter) {
    if (filter === "reading")
      return books.filter((b) => b.status === "reading");
    if (filter === "read") return books.filter((b) => b.status === "read");
    return books;
  }
  function openBook(book) {
    bookViewer = book;
    bookWin = fitWindow(380, 520);
  }
  function closeBookViewer() {
    bookViewer = null;
  }

  function openAlbum(idx, key) {
    photoAlbumSel = { ...photoAlbumSel, [idx]: key };
  }
  function closeAlbum(idx) {
    photoAlbumSel = { ...photoAlbumSel, [idx]: null };
  }

  function fitWindow(idealWidth, idealHeight) {
    if (!browser) return { x: 0, y: 0, width: idealWidth, height: idealHeight };
    const width = Math.min(idealWidth, window.innerWidth - 16);
    const height = Math.min(idealHeight, window.innerHeight - 56);
    const x = Math.max(4, Math.round((window.innerWidth - width) / 2));
    const y = Math.max(48, Math.round((window.innerHeight - height) / 2));
    return { x, y, width, height };
  }

  function openPhotoViewer(photos, index, label) {
    photoViewer = { photos, index, label };
    photoWin = fitWindow(640, 480);
  }
  function closePhotoViewer() {
    photoViewer = null;
  }
  function nextPhoto() {
    if (!photoViewer) return;
    photoViewer = {
      ...photoViewer,
      index: (photoViewer.index + 1) % photoViewer.photos.length,
    };
  }
  function prevPhoto() {
    if (!photoViewer) return;
    photoViewer = {
      ...photoViewer,
      index:
        (photoViewer.index - 1 + photoViewer.photos.length) %
        photoViewer.photos.length,
    };
  }

  function openMusicPlayer() {
    musicPlayerOpen = true;
    musicWin = fitWindow(420, 340);
  }
  function closeMusicPlayer() {
    musicPlayerOpen = false;
  }

  $: tid = theme ?? DEFAULT_THEME;

  function fmtDate(d) {
    if (!d) return "";
    const m = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const p = d.split("-");
    return m[+p[1] - 1] + " " + p[2] + ", " + p[0];
  }

  function cowsay(text) {
    const t = text || "moo";
    const w = t.length;
    return (
      " " +
      "_".repeat(w + 2) +
      "\n< " +
      t +
      " >\n " +
      "-".repeat(w + 2) +
      "\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||"
    );
  }

  function setApp(e, proj) {
    e.tApp = true;
    e.app = proj;
    e.title = proj.title;
    e.titlePath = "projects/" + proj.key;
    sectHint = "projects";
  }

  function makeEntry(cmdStr) {
    const parts = cmdStr.trim().split(/\s+/);
    const cmd = (parts[0] || "").toLowerCase();
    const arg = parts.slice(1).join(" ");
    const e = { cmd: cmdStr };
    const TITLES = {
      about: "About",
      whoami: "About",
      projects: "Projects",
      work: "Projects",
      blog: "Blog",
      posts: "Blog",
      library: "Library",
      books: "Library",
      music: "Music",
      photos: "Photography",
      photography: "Photography",
    };
    if (TITLES[cmd]) e.title = TITLES[cmd];
    const dimL = (t) => ({ text: t, color: "var(--dim)" });
    const fgL = (t) => ({ text: t, color: "var(--fg)" });
    const accL = (t) => ({ text: t, color: "var(--accent2)" });

    sectHint = null;
    switch (cmd) {
      case "./welcome.sh":
      case "home":
      case "cd":
        e.tHome = true;
        e.chips = ["about", "projects", "blog", "library", "music", "photos"];
        sectHint = "home";
        break;
      case "about":
      case "whoami":
        e.tAbout = true;
        sectHint = "about";
        break;
      case "projects":
      case "work":
        e.tProjects = true;
        sectHint = "projects";
        break;
      case "blog":
      case "posts":
        e.tBlog = true;
        e.blogCount = data.posts.length;
        e.posts = data.posts.map((p) => ({
          slug: p.slug,
          title: p.title,
          date: fmtDate(p.date),
          tags: p.tags,
          tagStr: p.tags.map((t) => "#" + t.toLowerCase()).join(" "),
        }));
        e.blogTags = [...new Set(data.posts.flatMap((p) => p.tags))];
        sectHint = "blog";
        break;
      case "timeblocker":
      case "./timeblocker":
      case "scale_pro":
      case "./scale_pro":
      case "scalepro":
        setApp(e, findProject(cmd));
        break;
      case "open":
      case "read": {
        if (findProject(arg)) {
          setApp(e, findProject(arg));
          break;
        }
        const p = findPost(arg);
        if (p) {
          const next = data.posts[data.posts.indexOf(p) + 1];
          if (next) e.pNext = { slug: next.slug, title: next.title };
          e.tPost = true;
          e.pTitle = p.title;
          e.pDate = fmtDate(p.date);
          e.pTags = p.tags.map((t) => "#" + t.toLowerCase()).join(" ");
          e.pContent = p.content;
        } else {
          e.tText = true;
          e.lines = [
            fgL(`open: post '${arg}' not found`),
            dimL("type 'blog' to list posts"),
          ];
        }
        sectHint = "blog";
        break;
      }
      case "library":
      case "books":
        e.tLibrary = true;
        e.libCount = data.books.length;
        e.books = data.books;
        sectHint = "library";
        break;
      case "music":
        e.tMusic = true;
        sectHint = "music";
        break;
      case "photos":
      case "photography":
        e.tPhotos = true;
        sectHint = "photos";
        break;
      case "help":
      case "?":
        e.tHelp = true;
        e.helpRows = [
          { cmd: "home", label: "home", desc: "back to the welcome screen" },
          { cmd: "about", label: "about", desc: "who is this guy" },
          { cmd: "projects", label: "projects", desc: "things I built" },
          { cmd: "blog", label: "blog", desc: "list posts (click to read)" },
          { cmd: "library", label: "library", desc: "what I'm reading" },
          { cmd: "music", label: "music", desc: "music production" },
          { cmd: "photos", label: "photos", desc: "photography grid" },
          {
            cmd: "themes",
            label: "themes",
            desc: "list themes · theme <name> to switch",
          },
          { cmd: "neofetch", label: "neofetch", desc: "system info" },
          { cmd: "contact", label: "contact", desc: "say hi" },
          { cmd: "clear", label: "clear", desc: "wipe the screen" },
        ];
        break;
      case "themes":
        e.tText = true;
        e.lines = [
          dimL("available themes — click a dot in the title bar, or:"),
        ].concat(Object.keys(THEMES).map((k) => fgL("  theme " + k)));
        break;
      case "theme": {
        if (THEMES[arg]) {
          e.tText = true;
          e.lines = [accL("theme set to " + arg)];
          if (browser) applyTheme(arg);
          theme = arg;
        } else {
          e.tText = true;
          e.lines = [
            fgL(`theme: unknown theme '${arg}'`),
            dimL("type 'themes' to list"),
          ];
        }
        break;
      }
      case "contact":
      case "email":
        e.tText = true;
        e.lines = [
          fgL("  mail   hi@jsm.sh"),
          fgL("  x      @_al_jassim"),
          fgL("  in     /in/jassimabdullatheef"),
        ];
        break;
      case "neofetch":
      case "fetch":
        e.tFetch = true;
        e.art =
          "     ▄▄▄▄▄▄▄\n   ▄█▀     ▀█▄\n  ██   ▄▄▄   ██\n  ██   ▀▀▀   ██\n   ▀█▄ ▄▄▄ ▄█▀\n     ▀▀▀▀▀▀▀\n    j s m . s h";
        break;
      case "sudo":
        e.tText = true;
        e.lines = [
          fgL("jassim is not in the sudoers file."),
          accL("This incident will be reported."),
        ];
        break;
      case "rm":
        e.tText = true;
        e.lines =
          cmdStr.includes("-rf") &&
          (cmdStr.includes("/") || cmdStr.includes("*"))
            ? [
                dimL("deleting /usr .......... done"),
                dimL("deleting /home ......... done"),
                dimL("deleting /self_esteem .. done"),
                accL("nice try. restoring from backup... done ✓"),
              ]
            : [
                fgL(
                  "rm: refusing to remove anything. This archive is precious.",
                ),
              ];
        break;
      case "cowsay":
        e.tCow = true;
        e.cow = cowsay(arg);
        break;
      case "ls":
        e.tText = true;
        e.lines = [
          {
            text: "about.md   projects/   blog/   library/   music/   photography/",
            color: "var(--accent)",
          },
        ];
        break;
      case "clear":
        break;
      case "":
        break;
      default:
        e.tText = true;
        e.lines = [
          fgL(`jsh: command not found: ${cmd}`),
          dimL("type 'help' or click the menu above"),
        ];
    }
    return e;
  }

  function run(cmdStr) {
    const c = cmdStr.trim();
    if (!c) return;
    pendingScroll = true;
    const cmd = c.split(/\s+/)[0].toLowerCase();
    if (c === "__skipboot") {
      finishBoot();
      return;
    }
    if (cmd === "clear") {
      history = [];
      inputVal = "";
      ctxOpen = false;
      cmdLog = [...cmdLog, c];
      histIdx = -1;
      activeIdx = null;
      return;
    }
    // Commands that own a URL go through the router; the entry is appended
    // once the navigation lands (see afterNavigate below).
    const path = pathForCmd(c);
    if (path && path !== normPath($page.url.pathname)) {
      navCmd = c;
      inputVal = "";
      ctxOpen = false;
      goto(path, { noScroll: true, keepFocus: true });
      return;
    }
    pushEntry(c);
  }

  function pushEntry(c) {
    pendingScroll = true;
    const entry = makeEntry(c);
    history = [...history, entry];
    inputVal = "";
    ctxOpen = false;
    cmdLog = [...cmdLog, c];
    histIdx = -1;
    activeIdx = null;
    if (sectHint) lastSection = sectHint;
    if (entry.tMusic) openMusicPlayer();
  }

  // What the user typed for the navigation in flight (e.g. `work` rather
  // than the canonical `projects`), and the path the last entry was for.
  let navCmd = null;
  let renderedPath = normPath($page.url.pathname);

  // Render the section for the current URL immediately — on the server too —
  // so every URL ships its own content rather than an empty shell.
  history = [makeEntry(cmdForPath(renderedPath))];
  if (sectHint) lastSection = sectHint;

  afterNavigate((nav) => {
    if (nav.type === "enter" || !nav.to) return;
    if (!nav.to.route.id?.startsWith("/(term)")) return;
    const path = normPath(nav.to.url.pathname);
    const typed = navCmd;
    navCmd = null;
    // Already showing this path (fresh mount, or restart) — nothing to add.
    if (path === renderedPath && !typed) return;
    renderedPath = path;
    pushEntry(typed ?? cmdForPath(path));
  });

  function finishBoot() {
    clearInterval(bootTimer);
    if (browser)
      try {
        localStorage.setItem("jsm_booted", "1");
      } catch (e) {}
    if (booting) booting = false;
    setTimeout(() => {
      if (inputEl) inputEl.focus({ preventScroll: true });
    }, 50);
  }

  function restart() {
    if (browser)
      try {
        localStorage.removeItem("jsm_booted");
      } catch (e) {}
    clearInterval(bootTimer);
    history = [];
    cmdLog = [];
    histIdx = -1;
    activeIdx = null;
    inputVal = "";
    ctxOpen = false;
    lastSection = "home";
    libraryShown = {};
    libraryFilter = {};
    blogFilter = {};
    photoAlbumSel = {};
    photoViewer = null;
    musicPlayerOpen = false;
    if (normPath($page.url.pathname) !== "/") {
      renderedPath = "/";
      goto("/", { noScroll: true, keepFocus: true });
    }
    bootN = 0;
    booting = true;
    bootTimer = setInterval(() => {
      if (bootN >= BOOT_LINES.length) {
        finishBoot();
        return;
      }
      bootN += 1;
    }, 260);
    history = [makeEntry("./welcome.sh")];
  }

  onMount(() => {
    theme = currentTheme();

    let booted = false;
    try {
      booted = !!localStorage.getItem("jsm_booted");
    } catch (e) {}

    // The boot sequence is for the front door only; deep links (a post from
    // a search result, say) go straight to their content.
    if (!booted && renderedPath === "/") {
      booting = true;
      bootTimer = setInterval(() => {
        if (bootN >= BOOT_LINES.length) {
          finishBoot();
          return;
        }
        bootN += 1;
      }, 260);
    }

    document.documentElement.classList.remove("jsm-first");
    if (history[0]?.tMusic) openMusicPlayer();
    // Focus the prompt without scrolling: a deep link should open at the top
    // of its content, not at the input line below it.
    if (!booting && inputEl && !liveApp) inputEl.focus({ preventScroll: true });

    const keyHandler = () => {
      if (booting) finishBoot();
    };
    window.addEventListener("keydown", keyHandler);

    return () => {
      clearInterval(bootTimer);
      window.removeEventListener("keydown", keyHandler);
    };
  });

  function scrollToLastEntry() {
    if (!scrollEl) return;
    const entries = scrollEl.querySelectorAll("[data-entry]");
    const last = entries[entries.length - 1];
    if (!last) {
      scrollEl.scrollTop = scrollEl.scrollHeight;
      return;
    }
    const pin = () => {
      scrollEl.scrollTop = last.offsetTop - 16;
    };
    pin();
    // Images inside the new entry load asynchronously and change its height,
    // which drags the scroll position away from the entry we just pinned to.
    // Re-pin whenever one finishes so we land in the right place.
    last.querySelectorAll("img").forEach((img) => {
      if (!img.complete) {
        img.addEventListener("load", pin, { once: true });
        img.addEventListener("error", pin, { once: true });
      }
    });
  }

  afterUpdate(() => {
    if (!scrollEl || !pendingScroll) return;
    pendingScroll = false;
    scrollToLastEntry();
  });

  $: iv = inputVal.trim().toLowerCase();
  $: ghostMatch =
    iv && !iv.includes(" ")
      ? COMMANDS.find((c) => c.startsWith(iv) && c !== iv)
      : null;

  $: menuItems = [
    "home",
    "about",
    "projects",
    "blog",
    "library",
    "music",
    "photos",
    "help",
  ].map((m) => ({
    cmd: m,
    label: m,
    href: SECTION_PATHS[m],
    active: m === lastSection,
  }));

  $: ctxItems = [
    { isHeader: true, label: "navigate" },
    { isItem: true, cmd: "home", label: "home" },
    { isItem: true, cmd: "help", label: "help" },
    { isItem: true, cmd: "clear", label: "clear terminal" },
    { isHeader: true, label: "theme" },
    ...Object.keys(THEMES).map((k) => ({
      isItem: true,
      cmd: "theme " + k,
      label: (k === tid ? "● " : "○ ") + k,
    })),
  ];

  // The page slot holds the running project app. It belongs to the most
  // recent entry that launched the app at the current URL; older launches
  // read as exited processes.
  $: livePath = normPath($page.url.pathname);
  $: liveAppIdx = history.reduce(
    (found, e, i) => (e.tApp && e.app.href === livePath ? i : found),
    -1,
  );

  $: liveApp = liveAppIdx >= 0 ? history[liveAppIdx].app : null;
  // A newly launched app gets a fresh window: as large as the screen allows,
  // and filling it outright on a phone. The prompt gives up the keyboard so
  // the app's own shortcuts work straight away.
  $: if (browser && (liveApp?.href ?? null) !== appWinFor) {
    appWinFor = liveApp?.href ?? null;
    if (liveApp) {
      appWin = fitWindow(1280, 860);
      appWinMax = window.innerWidth < 720;
      setTimeout(() => inputEl?.blur(), 0);
    }
  }

  $: displayEntries = (() => {
    const active = activeIdx == null ? history.length - 1 : activeIdx;
    return history.map((e, i) => ({ ...e, idx: i, on: i === active }));
  })();

  function activate(i, ev) {
    if (
      ev.target.closest("[data-cmd]") ||
      ev.target.tagName === "A" ||
      ev.target.closest("img")
    )
      return;
    // Clicks inside a running app belong to the app once it has focus.
    if (ev.target.closest(".app-frame") && i === liveAppIdx) {
      const cur = activeIdx == null ? history.length - 1 : activeIdx;
      if (cur === i) return;
    }
    activeIdx = i;
  }

  function exec(e) {
    e.stopPropagation();
    // Section links are real anchors: let the browser handle "open in new
    // tab" style clicks, and run everything else as a command.
    if (
      e.currentTarget.tagName === "A" &&
      (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)
    )
      return;
    e.preventDefault();
    const c = e.currentTarget.getAttribute("data-cmd");
    if (c) run(c);
  }

  // Lets keyboard users "click" a focused custom div/span (role="button")
  // with Enter or Space, same as a native button would.
  function activateOnKey(e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.currentTarget.click();
    }
  }

  function navigateBlock(direction) {
    if (!history.length) return;
    const cur = activeIdx == null ? history.length - 1 : activeIdx;
    const next = Math.min(history.length - 1, Math.max(0, cur + direction));
    activeIdx = next;
    if (!scrollEl) return;
    requestAnimationFrame(() => {
      const el = scrollEl.querySelector(`[data-idx="${next}"]`);
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function onKey(e) {
    if (e.key === "Enter") {
      run(inputVal);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (ghostMatch) inputVal = ghostMatch + " ";
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (activeIdx !== null) {
        navigateBlock(-1);
        return;
      }
      const idx = histIdx < 0 ? cmdLog.length - 1 : Math.max(0, histIdx - 1);
      if (cmdLog.length) {
        histIdx = idx;
        inputVal = cmdLog[idx];
      }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (activeIdx !== null) {
        navigateBlock(1);
        return;
      }
      if (histIdx < 0) return;
      const idx = histIdx + 1;
      if (idx >= cmdLog.length) {
        histIdx = -1;
        inputVal = "";
      } else {
        histIdx = idx;
        inputVal = cmdLog[idx];
      }
    } else if (e.key === "Escape" && activeIdx !== null) {
      e.preventDefault();
      activeIdx = null;
    }
  }

  async function onPostContentClick(e) {
    const btn = e.target.closest("[data-copy]");
    if (!btn) return;
    e.stopPropagation();
    const code = btn.closest(".code-block")?.querySelector("code");
    if (!code || !browser) return;
    try {
      await navigator.clipboard.writeText(code.innerText);
      const original = btn.textContent;
      btn.textContent = "copied";
      btn.classList.add("copied");
      setTimeout(() => {
        btn.textContent = original;
        btn.classList.remove("copied");
      }, 1500);
    } catch (err) {}
  }

  function onCtx(e) {
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - 210);
    const y = Math.min(e.clientY, window.innerHeight - 320);
    ctxOpen = true;
    ctxX = x;
    ctxY = y;
  }

  function onRootClick(e) {
    if (ctxOpen) ctxOpen = false;
    const sel = window.getSelection();
    const tag = e.target.tagName;
    if (
      (!sel || !sel.toString()) &&
      tag !== "A" &&
      tag !== "INPUT" &&
      !e.target.closest("[data-cmd]") &&
      !e.target.closest("img") &&
      !e.target.closest(".fwin")
    ) {
      if (inputEl) inputEl.focus({ preventScroll: true });
    }
  }

  function handleGlobalKey(e) {
    if (booting) {
      finishBoot();
      return;
    }
    if (photoViewer) {
      if (e.key === "ArrowRight") nextPhoto();
      else if (e.key === "ArrowLeft") prevPhoto();
      else if (e.key === "Escape") closePhotoViewer();
    }
    if (bookViewer && e.key === "Escape") closeBookViewer();
  }

  $: bootShownLines = BOOT_LINES.slice(0, bootN).map((t, i) => ({
    text: t || " ",
    color: i >= BOOT_LINES.length - 2 ? "var(--accent2)" : "var(--dim)",
  }));
  function buildMeta(url, status) {
    const path = normPath(url.pathname);
    const canonical = url.origin + (path === "/" ? "/" : path);
    if (status >= 400)
      return { title: `Not found — ${SITE_NAME}`, noindex: true, canonical };
    if (path.startsWith("/blog/")) {
      const post = data.posts.find((p) => "/blog/" + p.slug === path);
      if (post) {
        return {
          title: `${post.title} — ${SITE_NAME}`,
          description: post.excerpt,
          canonical,
          type: "article",
          jsonLd: {
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            headline: post.title,
            description: post.excerpt,
            datePublished: post.date || undefined,
            keywords: post.tags.join(", ") || undefined,
            url: canonical,
            mainEntityOfPage: canonical,
            author: { "@type": "Person", name: SITE_NAME, url: url.origin },
          },
        };
      }
    }
    const s = SEO[path] ?? SEO["/"];
    return {
      title: path === "/" ? s.title : `${s.title} — ${SITE_NAME}`,
      description: s.description,
      canonical,
      type: "website",
      jsonLd:
        path === "/"
          ? {
              "@context": "https://schema.org",
              "@type": "Person",
              name: SITE_NAME,
              url: url.origin,
              jobTitle: "Co-founder & CTO",
              worksFor: { "@type": "Organization", name: "Glance Care" },
              sameAs: [
                "https://x.com/_al_jassim",
                "https://www.linkedin.com/in/jassimabdullatheef/",
              ],
            }
          : null,
    };
  }
  $: meta = buildMeta($page.url, $page.status);
  // "<" is escaped so post text can never close the script element.
  $: jsonLdTag = meta.jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c")}</` +
      "script>"
    : "";

  $: cwdLabel = lastSection === "home" ? "" : lastSection;
  $: themeList = Object.keys(THEMES).map((k) => ({
    id: k,
    swatch: THEMES[k].swatch,
    active: k === tid,
  }));
</script>

<svelte:head>
  <title>{meta.title}</title>
  {#if meta.description}
    <meta name="description" content={meta.description} />
    <meta property="og:description" content={meta.description} />
  {/if}
  {#if meta.noindex}
    <meta name="robots" content="noindex" />
  {:else}
    <link rel="canonical" href={meta.canonical} />
    <meta property="og:url" content={meta.canonical} />
  {/if}
  <meta property="og:title" content={meta.title} />
  <meta property="og:type" content={meta.type ?? "website"} />
  <meta property="og:site_name" content={SITE_NAME} />
  <meta name="twitter:card" content="summary" />
  {@html jsonLdTag}
</svelte:head>

<svelte:window on:keydown={handleGlobalKey} />

<div
  class="term"
  class:inactive={$activePane !== "term"}
  style="padding-right:{$dockInsets.right}px; padding-bottom:{$dockInsets.bottom}px;"
  role="presentation"
  on:click={onRootClick}
  on:pointerdown={() => activePane.set("term")}
  on:focusin={(e) => {
    if (!e.target.closest(".fwin")) activePane.set("term");
  }}
  on:contextmenu={onCtx}
>
  <!-- title bar -->
  <div class="titlebar">
    <div class="dots">
      <div class="dot" style="background:#ff5f57;"></div>
      <div class="dot" style="background:#febc2e;"></div>
      <div class="dot" style="background:#28c840;"></div>
    </div>
    <button class="restart-btn" on:click={restart} title="Restart session"
      >⟲ <span class="restart-label">restart</span></button
    >
    <div class="titlebar-label">guest@jsm.sh — ~/{cwdLabel}</div>
    <div class="theme-dots" use:arrowNav>
      <span class="theme-label">theme</span>
      {#each themeList as t (t.id)}
        <div
          class="theme-dot"
          data-cmd="theme {t.id}"
          data-nav-item
          tabindex="0"
          role="button"
          aria-label="Switch to {t.id} theme"
          on:click={exec}
          on:keydown={activateOnKey}
          title={t.id}
          class:active={t.active}
          style="background:{t.swatch};"
        ></div>
      {/each}
    </div>
  </div>

  <!-- menu bar -->
  <div class="menubar" use:arrowNav>
    {#each menuItems as m (m.cmd)}
      <svelte:element
        this={m.href ? "a" : "div"}
        class="menu-item"
        class:active={m.active}
        href={m.href}
        data-cmd={m.cmd}
        data-nav-item
        tabindex="0"
        role={m.href ? undefined : "button"}
        aria-current={m.href && m.active ? "page" : undefined}
        on:click={exec}
        on:keydown={activateOnKey}
      >
        {m.label}
      </svelte:element>
    {/each}
  </div>

  <!-- terminal scroll area -->
  <div class="scroll term-scroll" bind:this={scrollEl}>
    {#each displayEntries as entry (entry.idx)}
      <div
        class="entry"
        class:on={entry.on}
        data-entry="1"
        data-idx={entry.idx}
        on:click={(ev) => activate(entry.idx, ev)}
      >
        <div class="cmd-line">
          <span class="prompt-user">guest@jsm.sh</span><span class="prompt-dim"
            >:~$</span
          >
          <span class="prompt-cmd">{entry.cmd}</span>
        </div>

        {#if entry.title}
          <div class="entry-title-row">
            <span class="entry-title-prompt"
              >~/{entry.titlePath ?? entry.title.toLowerCase()}</span
            >
            <h1 class="entry-title">{entry.title}</h1>
          </div>
        {/if}

        {#if entry.tText}
          <div style="margin-top: 6px;">
            {#each entry.lines as ln}
              <div style="color: {ln.color}; white-space: pre-wrap;">
                {ln.text}
              </div>
            {/each}
          </div>
        {/if}

        {#if entry.tHome}
          <div class="home-block">
            <div class="avatar">
              <img src={jassimImage} alt="jassim" />
              <div class="avatar-tint"></div>
              <div class="avatar-scan"></div>
            </div>
            <div class="home-copy">
              <h1 class="home-name">Jassim Abdul Latheef</h1>
              <div class="home-role"># builder · entrepreneur · cuirious</div>
              <div class="home-bio">
                Welcome to my corner of the web — a personal archive of
                discoveries and experiments as I navigate projects and ideas.
                Browse around; maybe you'll find something interesting.
              </div>
              <div class="home-chips" use:arrowNav>
                {#each entry.chips as c}
                  <a
                    class="chip"
                    href={SECTION_PATHS[c]}
                    data-cmd={c}
                    data-nav-item
                    on:click={exec}
                    on:keydown={activateOnKey}
                  >
                    {c}
                  </a>
                {/each}
              </div>
              <div class="home-tip">
                tip: type <span class="accent">help</span>, click anything, or
                right-click for a menu
              </div>
            </div>
          </div>
        {/if}

        {#if entry.tAbout}
          <div class="about-block">
            <div class="dim-line">// cat about.md</div>
            <div class="para">
              I try to make things all the time and break things occasionally.
              I'm an entrepreneur, currently working at <a
                href="https://www.glance.care"
                target="_blank">Glance Care</a
              > as a co-founder and CTO.
            </div>
            <div class="para">
              I've always been curious, and I'm lucky to have found a job that
              lets me turn that curiosity into something meaningful — helping
              people improve their lives, bit by bit, while doing what I love.
            </div>
            <div class="para">
              I design and build products, and I enjoy every part of the
              process.
            </div>
            <div class="para para-fg">
              Philosophy: everything we take for granted today is the result of
              someone's effort to make things better. It's our responsibility to
              keep pushing humanity forward.
            </div>
            <div class="para">
              Professionally, I had the opportunity to work with some amazing
              people and companies. I've worked with startups, agencies, and
              enterprises, and I've learned a lot from each experience. I've
              worked on projects ranging from small websites to large-scale
              applications on various capacities, and I've had the chance to
              work with a wide range of technologies and tools.
            </div>
            <div class="about-links">
              <a href="https://x.com/_al_jassim" target="_blank"
                >x/@_al_jassim</a
              >
              <a
                href="https://www.linkedin.com/in/jassimabdullatheef/"
                target="_blank">linkedin/jassimabdullatheef</a
              >
              <a href="mailto:hi@jsm.sh">hi@jsm.sh</a>
            </div>
          </div>
        {/if}

        {#if entry.tProjects}
          <div class="projects-block" use:arrowNav>
            {#each PROJECTS as p}
              <div class="project-card">
                <h2 class="project-name">{p.name}</h2>
                <div class="project-desc">{p.desc}</div>
                <a
                  href={p.href}
                  class="project-link"
                  data-cmd="./{p.key}"
                  data-nav-item
                  on:click={exec}>./{p.key} →</a
                >
              </div>
            {/each}
          </div>
        {/if}

        {#if entry.tApp}
          <div class="app-block">
            <div class="post-breadcrumb">
              <a
                class="back-link"
                href="/projects"
                data-cmd="projects"
                on:click={exec}
                on:keydown={activateOnKey}>← projects</a
              >
              <span class="sep">/</span>
              <span class="dim-small"
                >{entry.idx === liveAppIdx ? "running" : "exited"}</span
              >
            </div>
            <div class="para app-desc">{entry.app.desc}</div>
            {#if entry.idx === liveAppIdx}
              <div class="dim-small" style="margin-top: 8px;">
                [running in its own window] — close the window to exit
              </div>
            {:else}
              <div class="dim-small" style="margin-top: 8px;">
                [process exited] —
                <a
                  href={entry.app.href}
                  data-cmd="./{entry.app.key}"
                  on:click={exec}>./{entry.app.key}</a
                > to relaunch
              </div>
            {/if}
          </div>
        {/if}

        {#if entry.tBlog}
          {@const tag = blogFilter[entry.idx] ?? "all"}
          {@const shownPosts =
            tag === "all"
              ? entry.posts
              : entry.posts.filter((p) => p.tags.includes(tag))}
          <div class="blog-block">
            <div class="dim-small">
              {shownPosts.length} posts — click one to read
            </div>
            {#if entry.blogTags.length > 1}
              <div class="library-filters" use:arrowNav>
                {#each ["all", ...entry.blogTags] as t}
                  <div
                    class="filter-chip"
                    class:active={tag === t}
                    data-nav-item
                    tabindex="0"
                    role="button"
                    aria-pressed={tag === t}
                    on:click={(e) => {
                      e.stopPropagation();
                      blogFilter = { ...blogFilter, [entry.idx]: t };
                    }}
                    on:keydown={activateOnKey}
                  >
                    {t === "all" ? "all" : "#" + t.toLowerCase()}
                  </div>
                {/each}
              </div>
            {/if}
            <div use:arrowNav>
              {#each shownPosts as p (p.slug)}
                <a
                  class="post-row"
                  href="/blog/{p.slug}"
                  data-cmd="open {p.slug}"
                  data-nav-item
                  on:click={exec}
                  on:keydown={activateOnKey}
                >
                  <div class="post-date">{p.date}</div>
                  <div>
                    <div class="post-title">{p.title}</div>
                    <div class="post-tags">{p.tagStr}</div>
                  </div>
                </a>
              {/each}
            </div>
          </div>
        {/if}

        {#if entry.tPost}
          <article class="post-block">
            <div class="post-breadcrumb">
              <a
                class="back-link"
                href="/blog"
                data-cmd="blog"
                on:click={exec}
                on:keydown={activateOnKey}>← blog</a
              >
              <span class="sep">/</span>
              <span class="dim-small">reading</span>
            </div>
            <h1 class="post-page-title">{entry.pTitle}</h1>
            <div class="dim-small post-meta">{entry.pDate} · {entry.pTags}</div>
            <div class="post-content" on:click={onPostContentClick}>
              {@html entry.pContent}
            </div>
            {#if entry.pNext}
              <a
                href="/blog/{entry.pNext.slug}"
                data-cmd="open {entry.pNext.slug}"
                on:click={exec}
                class="post-full-link">next: {entry.pNext.title} →</a
              >
            {/if}
          </article>
        {/if}

        {#if entry.tLibrary}
          {@const filt = libraryFilter[entry.idx] ?? "all"}
          {@const shownBooks = filterBooks(entry.books, filt)}
          <div class="library-block">
            <div class="para">
              This is a log of books I'm currently reading and have read in the
              past. I'm putting it out there for me to keep track as well as for
              anyone who likes to discover more.
            </div>
            <div class="dim-small" style="margin-top: 8px;">
              // {entry.libCount} books · synced from Goodreads
            </div>
            <div class="library-filters" use:arrowNav>
              {#each [["all", "all"], ["reading", "reading"], ["read", "read"]] as [key, label]}
                <div
                  class="filter-chip"
                  class:active={filt === key}
                  data-nav-item
                  tabindex="0"
                  role="button"
                  aria-pressed={filt === key}
                  on:click={(e) => {
                    e.stopPropagation();
                    setLibraryFilter(entry.idx, key);
                  }}
                  on:keydown={activateOnKey}
                >
                  {label}
                </div>
              {/each}
            </div>
          </div>
          <div class="library-block-books">
            <div class="books-grid" use:arrowNav>
              {#each shownBooks.slice(0, libraryShown[entry.idx] ?? LIBRARY_PAGE_SIZE) as b}
                <div
                  class="book"
                  data-nav-item
                  tabindex="0"
                  role="button"
                  aria-label="View details for {b.title}"
                  on:click={(e) => {
                    e.stopPropagation();
                    openBook(b);
                  }}
                  on:keydown={activateOnKey}
                >
                  <div class="book-cover">
                    <img use:lazyLoad={b.cover} alt={b.title} />
                  </div>
                  <div class="book-title" title={b.title}>{b.title}</div>
                  <div class="book-author">{b.author}</div>
                  <div class="book-meta">
                    <span class="book-rating">{b.rating}</span>
                    <span
                      class="book-status"
                      style="color:{b.status === 'reading'
                        ? 'var(--accent)'
                        : 'var(--dim)'};">{b.status}</span
                    >
                  </div>
                </div>
              {/each}
            </div>
            {#if (libraryShown[entry.idx] ?? LIBRARY_PAGE_SIZE) < shownBooks.length}
              <div class="library-actions" use:arrowNav>
                <button
                  class="load-more"
                  data-nav-item
                  on:click={() => loadMoreBooks(entry.idx, shownBooks.length)}
                >
                  load more ({shownBooks.length -
                    (libraryShown[entry.idx] ?? LIBRARY_PAGE_SIZE)} remaining) →
                </button>
                <button
                  class="load-more"
                  data-nav-item
                  on:click={() => loadAllBooks(entry.idx, shownBooks.length)}
                >
                  load all →
                </button>
              </div>
            {/if}
          </div>
        {/if}

        {#if entry.tMusic}
          <div class="music-block">
            <div class="para">Music student & amaeture producer</div>
            <div class="stream-block">
              <div class="dim-small stream-label">
                // stream --source soundcloud
              </div>
              <button class="open-player" on:click={openMusicPlayer}
                >▶ open player</button
              >
            </div>
          </div>
        {/if}

        {#if entry.tPhotos}
          <div class="photos-block">
            <div class="para">
              As an amateur photographer, I enjoy capturing landscapes and
              cityscapes. These are a few shots I've taken over the years with
              various cameras, including the Canon 6D, 7D Mark II, and Fuji
              XT20. I usually do my post-processing in Adobe Lightroom. Just a
              heads-up—I'm colorblind, so please excuse any color correction
              quirks.
            </div>
            {#if !photoAlbumSel[entry.idx]}
              <div class="dim-small" style="margin-top: 8px;">
                // ls ~/photography — {data.albums.length} albums
              </div>
              <div class="albums-grid" use:arrowNav>
                {#each data.albums as al}
                  <div
                    class="album-card"
                    data-nav-item
                    tabindex="0"
                    role="button"
                    aria-label="Open {al.label} album"
                    on:click={(e) => {
                      e.stopPropagation();
                      openAlbum(entry.idx, al.key);
                    }}
                    on:keydown={activateOnKey}
                  >
                    <div class="album-cover">
                      <img use:lazyLoad={al.cover} alt={al.label} />
                    </div>
                    <div class="album-label">{al.label}</div>
                    <div class="album-count">{al.count} photos</div>
                  </div>
                {/each}
              </div>
            {:else}
              {@const album = data.albums.find(
                (a) => a.key === photoAlbumSel[entry.idx],
              )}
              <div class="album-header">
                <span
                  class="back-link"
                  tabindex="0"
                  role="button"
                  on:click={(e) => {
                    e.stopPropagation();
                    closeAlbum(entry.idx);
                  }}
                  on:keydown={activateOnKey}>← albums</span
                >
                <span class="sep">/</span>
                <span class="dim-small">{album?.label}</span>
              </div>
              <div class="photos-grid" use:arrowNav>
                {#each album?.photos ?? [] as src, i}
                  <div
                    class="photo"
                    data-nav-item
                    tabindex="0"
                    role="button"
                    aria-label="Open photo {i + 1}"
                    on:click={(e) => {
                      e.stopPropagation();
                      openPhotoViewer(album.photos, i, album.label);
                    }}
                    on:keydown={activateOnKey}
                  >
                    <img use:lazyLoad={src} alt="" />
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        {/if}

        {#if entry.tHelp}
          <div class="help-block" use:arrowNav>
            {#each entry.helpRows as h}
              <div class="help-row">
                <svelte:element
                  this={SECTION_PATHS[h.cmd] ? "a" : "div"}
                  class="help-cmd"
                  href={SECTION_PATHS[h.cmd]}
                  data-cmd={h.cmd}
                  data-nav-item
                  tabindex="0"
                  role={SECTION_PATHS[h.cmd] ? undefined : "button"}
                  on:click={exec}
                  on:keydown={activateOnKey}
                >
                  {h.label}
                </svelte:element>
                <div class="dim-small">{h.desc}</div>
              </div>
            {/each}
          </div>
        {/if}

        {#if entry.tCow}
          <pre class="cow">{entry.cow}</pre>
        {/if}

        {#if entry.tFetch}
          <div class="fetch-block">
            <pre class="fetch-art">{entry.art}</pre>
            <div class="fetch-info">
              <div>
                <span class="accent2-b">guest</span><span class="dim-small"
                  >@</span
                ><span class="accent2-b">jsm.sh</span>
              </div>
              <div class="dim-small">─────────────</div>
              <div><span class="accent">OS</span>: JSM/OS 3.0 (web)</div>
              <div>
                <span class="accent">Role</span>: Co-founder &amp; CTO, Glance
                Care
              </div>
              <div><span class="accent">Shell</span>: jsh 1.0</div>
              <div><span class="accent">Theme</span>: {tid}</div>
              <div>
                <span class="accent">Uptime</span>: curious since forever
              </div>
            </div>
          </div>
        {/if}
      </div>
    {/each}

    <!-- input line -->
    <div class="input-line">
      <span class="prompt-user" style="white-space: nowrap;">guest@jsm.sh</span
      ><span class="prompt-dim">:~$</span>
      <input
        bind:this={inputEl}
        bind:value={inputVal}
        on:keydown={onKey}
        aria-label="Terminal command"
        spellcheck="false"
        autocomplete="off"
      />
    </div>
    {#if ghostMatch}
      <div class="ghost">tab ⇥ to complete: {ghostMatch}</div>
    {/if}
  </div>

  <!-- context menu -->
  {#if ctxOpen}
    <div class="ctx-menu" style="left: {ctxX}px; top: {ctxY}px;" use:arrowNav>
      {#each ctxItems as ci}
        {#if ci.isHeader}
          <div class="ctx-header">{ci.label}</div>
        {:else if ci.isItem}
          <div
            class="ctx-item"
            data-cmd={ci.cmd}
            data-nav-item
            tabindex="0"
            role="button"
            on:click={exec}
            on:keydown={activateOnKey}
          >
            {ci.label}
          </div>
        {/if}
      {/each}
    </div>
  {/if}

  <!-- project app window -->
  {#if liveApp}
    <FloatingWindow
      id="app"
      title="./{liveApp.key}"
      bind:x={appWin.x}
      bind:y={appWin.y}
      bind:width={appWin.width}
      bind:height={appWin.height}
      bind:maximized={appWinMax}
      minWidth={320}
      minHeight={240}
      on:close={() => run("projects")}
    >
      <div class="app-frame">
        <slot />
      </div>
    </FloatingWindow>
  {/if}

  <!-- photo viewer window -->
  {#if photoViewer}
    <FloatingWindow
      id="photo"
      title={photoViewer.label}
      bind:x={photoWin.x}
      bind:y={photoWin.y}
      bind:width={photoWin.width}
      bind:height={photoWin.height}
      minWidth={220}
      minHeight={180}
      on:close={closePhotoViewer}
    >
      <div class="viewer">
        <button
          class="viewer-nav viewer-prev"
          on:click|stopPropagation={prevPhoto}
          aria-label="Previous photo">‹</button
        >
        <img
          src={photoViewer.photos[photoViewer.index]}
          alt=""
          class="viewer-img"
        />
        <button
          class="viewer-nav viewer-next"
          on:click|stopPropagation={nextPhoto}
          aria-label="Next photo">›</button
        >
        <div class="viewer-counter">
          {photoViewer.index + 1} / {photoViewer.photos.length}
        </div>
      </div>
    </FloatingWindow>
  {/if}

  <!-- book metadata window -->
  {#if bookViewer}
    <FloatingWindow
      id="book"
      title={bookViewer.title}
      bind:x={bookWin.x}
      bind:y={bookWin.y}
      bind:width={bookWin.width}
      bind:height={bookWin.height}
      minWidth={260}
      minHeight={320}
      on:close={closeBookViewer}
    >
      <div class="book-detail">
        <div class="book-detail-cover">
          <img src={bookViewer.cover} alt={bookViewer.title} />
        </div>
        <div class="book-detail-title">{bookViewer.title}</div>
        <div class="book-detail-author">{bookViewer.author}</div>
        {#if bookViewer.rating}<div class="book-detail-row">
            <span>rating</span><span>{bookViewer.rating}</span>
          </div>{/if}
        <div class="book-detail-row">
          <span>status</span><span
            style="color:{bookViewer.status === 'reading'
              ? 'var(--accent)'
              : 'var(--dim)'};">{bookViewer.status}</span
          >
        </div>
        {#if bookViewer.dateRead}<div class="book-detail-row">
            <span>date read</span><span>{fmtDate(bookViewer.dateRead)}</span>
          </div>{/if}
        {#if bookViewer.publisher}<div class="book-detail-row">
            <span>publisher</span><span>{bookViewer.publisher}</span>
          </div>{/if}
        {#if bookViewer.year}<div class="book-detail-row">
            <span>published</span><span>{bookViewer.year}</span>
          </div>{/if}
        {#if bookViewer.pages}<div class="book-detail-row">
            <span>pages</span><span>{bookViewer.pages}</span>
          </div>{/if}
        {#if bookViewer.binding}<div class="book-detail-row">
            <span>binding</span><span>{bookViewer.binding}</span>
          </div>{/if}
      </div>
    </FloatingWindow>
  {/if}

  <!-- music player window -->
  {#if musicPlayerOpen}
    <FloatingWindow
      id="music"
      title="stream --source soundcloud"
      bind:x={musicWin.x}
      bind:y={musicWin.y}
      bind:width={musicWin.width}
      bind:height={musicWin.height}
      minWidth={220}
      minHeight={160}
      on:close={closeMusicPlayer}
    >
      <div class="player-wrap">
        <iframe
          title="soundcloud player"
          width="100%"
          height="100%"
          scrolling="no"
          frameborder="no"
          allow="autoplay"
          src={MUSIC_EMBED_URL}
        ></iframe>
      </div>
    </FloatingWindow>
  {/if}

  <!-- scanlines -->
  <div class="scanlines"></div>

  <!-- boot overlay -->
  {#if booting}
    <div class="boot" data-cmd="__skipboot" on:click={exec}>
      {#each bootShownLines as bl}
        <div style="color: {bl.color}; font-size: 13px; white-space: pre-wrap;">
          {bl.text}
        </div>
      {/each}
      <div class="boot-hint">press any key or click to skip</div>
    </div>
  {/if}
</div>

<!-- Section routes are URL markers only (the terminal above renders their
     content); project apps are slotted into their own window instead. -->
{#if liveAppIdx < 0}
  <slot />
{/if}

<style lang="scss">
  :global(html, body) {
    margin: 0;
    padding: 0;
  }

  .term {
    height: 100vh;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    background: var(--bg, #070c08);
    color: var(--fg, #9fe8b2);
    font-family: "JetBrains Mono", monospace;
    font-size: 14px;
    line-height: 1.6;
    overflow: hidden;
    position: relative;
    color-scheme: dark;
  }
  // When a window has focus the terminal recedes a little.
  .term > .titlebar,
  .term > .menubar,
  .term > .scroll {
    transition: filter 0.15s ease;
  }
  .term.inactive > .titlebar,
  .term.inactive > .menubar,
  .term.inactive > .scroll {
    filter: brightness(0.78);
  }
  :global(:root[data-term="solar-light"]) .term {
    color-scheme: light;
  }

  .term :global(a) {
    color: var(--link, #7de8a4);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .term :global(a:hover) {
    color: var(--accent2, #b7ffd0);
  }
  .term ::selection {
    background: var(--dim, #4e7a5c);
    color: var(--bg, #070c08);
  }
  // Commands that are real links keep their command styling rather than the
  // generic link look above.
  .term .chip,
  .term .help-cmd,
  .term .menu-item,
  .term .back-link,
  .term .post-row {
    text-decoration: none;
  }
  .term .chip,
  .term .help-cmd {
    color: var(--accent, #3dd97a);
    &:hover {
      color: var(--accent2, #b7ffd0);
    }
  }
  .term .back-link {
    color: var(--dim, #4e7a5c);
    &:hover {
      color: var(--accent2, #b7ffd0);
    }
  }
  .term .post-row,
  .term .post-row:hover {
    color: inherit;
  }
  .term .menu-item {
    color: var(--dim, #4e7a5c);
    &.active,
    &:hover {
      color: var(--accent2, #b7ffd0);
      background: var(--border, #1b2e20);
    }
  }
  .term h1,
  .term h2 {
    margin: 0;
  }
  .term h2.project-name {
    font-size: inherit;
  }
  .term h1.post-page-title {
    margin-top: 10px;
  }
  .app-block {
    margin-top: 10px;
  }
  .app-desc {
    max-width: 72ch;
    margin-bottom: 16px;
  }
  .app-frame {
    padding: 16px 18px 24px;
    min-height: 100%;
    background: var(--bg, #070c08);
    color: var(--fg, #9fe8b2);
  }
  // Base layer for the project apps. Wrapped in :where() so it carries no
  // specificity and each app's own scoped styles always win.
  :global(:where(.app-frame) *),
  :global(:where(.app-frame) *::before),
  :global(:where(.app-frame) *::after) {
    box-sizing: border-box;
  }
  :global(:where(.app-frame) :where(h1, h2, h3, h4, h5, h6)) {
    margin: 0;
    font-size: 100%;
    font-weight: 700;
    color: var(--accent2, #b7ffd0);
  }
  :global(:where(.app-frame) :where(p, ul, ol, li, figure, fieldset, pre)) {
    margin: 0;
    padding: 0;
  }
  :global(:where(.app-frame) :where(ul)) {
    list-style: none;
  }
  :global(:where(.app-frame) :where(button, input, select, textarea)) {
    font-family: inherit;
    font-size: inherit;
    margin: 0;
  }
  :global(:where(.app-frame) :where(img, svg)) {
    max-width: 100%;
  }
  :global(:where(.app-frame) :where(.columns)) {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  :global(:where(.app-frame) :where(.column)) {
    flex: 1 1 0;
    min-width: 0;
  }
  :global(:where(.app-frame) :where(.is-flex)) {
    display: flex;
  }
  :global(:where(.app-frame) :where(.is-justify-content-space-between)) {
    justify-content: space-between;
  }
  :global(:where(.app-frame) :where(.is-justify-content-flex-start)) {
    justify-content: flex-start;
  }
  :global(:where(.app-frame) :where(.is-justify-content-flex-end)) {
    justify-content: flex-end;
  }
  :global(:where(.app-frame) :where(.is-align-items-center)) {
    align-items: center;
  }

  // First visit: keep the server-rendered content out of sight until the
  // boot overlay is up (class set by the inline script in app.html).
  :global(html.jsm-first) .scroll {
    visibility: hidden;
  }

  .entry {
    margin: 0 -14px 4px -14px;
    padding: 8px 14px 14px 14px;
    border-radius: 6px;
    border-left: 2px solid transparent;
    opacity: 0.4;
    cursor: pointer;
    transition:
      opacity 0.18s ease,
      background 0.18s ease;
    &.on {
      border-left-color: var(--accent, #3dd97a);
      background: var(--bg2, #0c130d);
      opacity: 1;
      cursor: default;
    }
  }

  .term :global([data-nav-item]:focus-visible),
  .term :global(.back-link:focus-visible) {
    outline: 2px solid var(--accent, #3dd97a);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .titlebar {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 10px 16px;
    background: var(--bg2, #0c130d);
    border-bottom: 1px solid var(--border, #1b2e20);
    flex-shrink: 0;
  }
  .dots {
    display: flex;
    gap: 7px;
  }
  .dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
  }
  .restart-btn {
    background: transparent;
    border: 1px solid var(--border, #1b2e20);
    color: var(--dim, #4e7a5c);
    padding: 3px 10px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 11px;
    font-family: inherit;
    flex-shrink: 0;
  }
  .restart-btn:hover {
    color: var(--accent2, #b7ffd0);
    background: var(--border, #1b2e20);
  }
  .titlebar-label {
    flex: 1;
    min-width: 0;
    text-align: center;
    color: var(--dim, #4e7a5c);
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .theme-dots {
    display: flex;
    gap: 6px;
    align-items: center;
    flex-shrink: 0;
  }
  .theme-label {
    color: var(--dim, #4e7a5c);
    font-size: 11px;
    margin-right: 2px;
  }
  .theme-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--border, #1b2e20);
    cursor: pointer;
    &.active {
      border-color: var(--accent2, #b7ffd0);
    }
  }

  .menubar {
    display: flex;
    gap: 4px;
    padding: 6px 12px;
    background: var(--bg2, #0c130d);
    border-bottom: 1px solid var(--border, #1b2e20);
    flex-shrink: 0;
    flex-wrap: wrap;
  }
  .menu-item {
    padding: 3px 12px;
    cursor: pointer;
    font-size: 12.5px;
    border-radius: 4px;
    &:hover {
      color: var(--accent2, #b7ffd0);
      background: var(--border, #1b2e20);
    }
  }

  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 20px 24px 30vh 24px;
  }
  .term-scroll::-webkit-scrollbar {
    width: 10px;
  }
  .term-scroll::-webkit-scrollbar-track {
    background: transparent;
  }
  .term-scroll::-webkit-scrollbar-thumb {
    background: var(--border, #1b2e20);
    border-radius: 5px;
  }

  .cmd-line {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .prompt-user {
    color: var(--accent, #3dd97a);
    font-weight: 500;
  }
  .prompt-dim {
    color: var(--dim, #4e7a5c);
  }
  .prompt-cmd {
    color: var(--fg, #9fe8b2);
  }

  .entry-title-row {
    display: flex;
    align-items: baseline;
    gap: 14px;
    margin-top: 14px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border, #1b2e20);
  }
  .entry-title-prompt {
    color: var(--dim, #4e7a5c);
    font-size: 13px;
  }
  .entry-title {
    font-size: 26px;
    font-weight: 700;
    color: var(--accent2, #b7ffd0);
    letter-spacing: -0.01em;
  }

  .home-block {
    margin-top: 14px;
    display: flex;
    gap: 24px;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .avatar {
    position: relative;
    width: 128px;
    height: 128px;
    flex-shrink: 0;
    border: 1px solid var(--border, #1b2e20);
    padding: 4px;
    background: var(--bg2, #0c130d);
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      filter: grayscale(1) contrast(1.25) brightness(0.95);
    }
  }
  .avatar-tint {
    position: absolute;
    inset: 4px;
    background: var(--accent, #3dd97a);
    mix-blend-mode: multiply;
    opacity: 0.45;
    pointer-events: none;
  }
  .avatar-scan {
    position: absolute;
    inset: 4px;
    background: repeating-linear-gradient(
      0deg,
      transparent 0px,
      transparent 2px,
      rgba(0, 0, 0, 0.25) 3px
    );
    pointer-events: none;
  }
  .home-copy {
    flex: 1;
    min-width: 280px;
  }
  .home-name {
    font-size: 22px;
    font-weight: 700;
    color: var(--accent2, #b7ffd0);
  }
  .home-role {
    color: var(--dim, #4e7a5c);
    margin-bottom: 10px;
  }
  .home-bio {
    max-width: 62ch;
    text-wrap: pretty;
  }
  .home-chips {
    display: flex;
    gap: 10px;
    margin-top: 14px;
    flex-wrap: wrap;
  }
  .home-tip {
    color: var(--dim, #4e7a5c);
    margin-top: 14px;
    font-size: 12px;
  }
  .accent {
    color: var(--accent, #3dd97a);
  }

  .chip {
    border: 1px solid var(--border, #1b2e20);
    color: var(--accent, #3dd97a);
    padding: 3px 14px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 13px;
    &:hover {
      background: var(--border, #1b2e20);
      color: var(--accent2, #b7ffd0);
    }
  }

  .about-block {
    margin-top: 10px;
    max-width: 72ch;
  }
  .dim-line {
    color: var(--dim, #4e7a5c);
  }
  .dim-small {
    color: var(--dim, #4e7a5c);
    font-size: 12.5px;
  }
  .para {
    margin-top: 10px;
    text-wrap: pretty;
  }
  .para-fg {
    color: var(--fg, #9fe8b2);
  }
  .about-links {
    margin-top: 14px;
    display: flex;
    gap: 18px;
    flex-wrap: wrap;
    font-size: 13px;
  }

  .projects-block {
    margin-top: 10px;
    display: flex;
    gap: 14px;
    flex-wrap: wrap;
  }
  .project-card {
    border: 1px solid var(--border, #1b2e20);
    background: var(--bg2, #0c130d);
    border-radius: 6px;
    padding: 16px 18px;
    width: 340px;
  }
  .project-name {
    color: var(--accent2, #b7ffd0);
    font-weight: 700;
  }
  .project-desc {
    font-size: 13px;
    margin-top: 6px;
    text-wrap: pretty;
  }
  .project-link {
    font-size: 12.5px;
    display: inline-block;
    margin-top: 10px;
  }

  .blog-block {
    margin-top: 10px;
  }
  .post-row {
    display: grid;
    grid-template-columns: 110px 1fr;
    gap: 14px;
    padding: 9px 10px;
    border-radius: 4px;
    cursor: pointer;
    border-left: 2px solid transparent;
    margin-bottom: 8px;
    &:hover {
      background: var(--bg2, #0c130d);
      border-left: 2px solid var(--accent, #3dd97a);
    }
  }
  .post-date {
    color: var(--dim, #4e7a5c);
    font-size: 12.5px;
  }
  .post-title {
    color: var(--fg, #9fe8b2);
    font-weight: 500;
  }
  .post-tags {
    color: var(--dim, #4e7a5c);
    font-size: 12.5px;
    margin-top: 2px;
  }

  .post-block {
    margin-top: 14px;
    max-width: 74ch;
  }
  .post-breadcrumb {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }
  .back-link {
    color: var(--dim, #4e7a5c);
    font-size: 12.5px;
    cursor: pointer;
    &:hover {
      color: var(--accent2, #b7ffd0);
    }
  }
  .sep {
    color: var(--border, #1b2e20);
  }
  .post-page-title {
    font-size: 27px;
    font-weight: 700;
    color: var(--accent2, #b7ffd0);
    text-wrap: pretty;
    line-height: 1.25;
    margin-top: 10px;
  }
  .post-meta {
    margin: 8px 0 4px 0;
  }
  .post-content {
    margin: 14px 0;
    font-size: 14.5px;
  }
  .post-content :global(p) {
    margin: 0 0 14px 0;
    line-height: 1.75;
    text-wrap: pretty;
  }
  .post-content :global(h1),
  .post-content :global(h2),
  .post-content :global(h3) {
    color: var(--accent2, #b7ffd0);
    margin: 22px 0 10px;
    line-height: 1.3;
  }
  .post-content :global(h2) {
    font-size: 19px;
  }
  .post-content :global(h3) {
    font-size: 16px;
  }
  .post-content :global(ul),
  .post-content :global(ol) {
    margin: 0 0 14px 0;
    padding-left: 22px;
  }
  .post-content :global(li) {
    margin-bottom: 6px;
  }
  .post-content :global(img) {
    max-width: 100%;
    border-radius: 6px;
    margin: 10px 0;
    display: block;
  }
  .post-content :global(blockquote) {
    border-left: 2px solid var(--border, #1b2e20);
    padding-left: 14px;
    margin: 14px 0;
    color: var(--dim, #4e7a5c);
  }
  .post-content :global(code) {
    background: var(--bg2, #0c130d);
    padding: 2px 5px;
    border-radius: 3px;
    font-size: 0.9em;
  }

  .post-content :global(.code-block) {
    margin: 18px 0;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid var(--border, #1b2e20);
    background: var(--bg2, #0c130d);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  }
  .post-content :global(.code-block-bar) {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    background: var(--bg, #070c08);
    border-bottom: 1px solid var(--border, #1b2e20);
  }
  .post-content :global(.code-block-dots) {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }
  .post-content :global(.code-block-dots i) {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--border, #1b2e20);
    font-style: normal;
    display: block;
  }
  .post-content :global(.code-block-lang) {
    flex: 1;
    color: var(--dim, #4e7a5c);
    font-size: 11.5px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .post-content :global(.code-block-copy) {
    background: transparent;
    border: 1px solid var(--border, #1b2e20);
    color: var(--dim, #4e7a5c);
    padding: 2px 10px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 11px;
    font-family: inherit;
  }
  .post-content :global(.code-block-copy:hover) {
    color: var(--accent2, #b7ffd0);
    background: var(--border, #1b2e20);
  }
  .post-content :global(.code-block-copy.copied) {
    color: var(--accent, #3dd97a);
    border-color: var(--accent, #3dd97a);
  }
  .post-content :global(.code-block-body) {
    display: flex;
    overflow-x: auto;
  }
  .post-content :global(.code-block-gutter) {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    padding: 12px 0;
    text-align: right;
    user-select: none;
  }
  .post-content :global(.code-block-gutter span) {
    display: block;
    padding: 0 12px;
    color: var(--dim, #4e7a5c);
    opacity: 0.55;
    font-size: 12.5px;
    line-height: 1.6;
  }
  .post-content :global(.code-block-pre) {
    flex: 1;
    margin: 0;
    padding: 12px 14px;
    background: none;
    border-left: 1px solid var(--border, #1b2e20);
  }
  .post-content :global(.code-block-pre code) {
    background: none;
    padding: 0;
    font-size: 12.5px;
    line-height: 1.6;
    white-space: pre;
  }
  .post-content :global(.hljs-comment),
  .post-content :global(.hljs-quote) {
    color: var(--dim, #4e7a5c);
    font-style: italic;
  }
  .post-content :global(.hljs-keyword),
  .post-content :global(.hljs-selector-tag),
  .post-content :global(.hljs-literal),
  .post-content :global(.hljs-section),
  .post-content :global(.hljs-link) {
    color: var(--accent, #3dd97a);
  }
  .post-content :global(.hljs-string),
  .post-content :global(.hljs-title),
  .post-content :global(.hljs-name),
  .post-content :global(.hljs-type),
  .post-content :global(.hljs-attribute),
  .post-content :global(.hljs-symbol),
  .post-content :global(.hljs-bullet),
  .post-content :global(.hljs-addition),
  .post-content :global(.hljs-variable),
  .post-content :global(.hljs-template-tag),
  .post-content :global(.hljs-template-variable) {
    color: var(--accent2, #b7ffd0);
  }
  .post-content :global(.hljs-number),
  .post-content :global(.hljs-meta),
  .post-content :global(.hljs-built_in),
  .post-content :global(.hljs-builtin-name),
  .post-content :global(.hljs-attr),
  .post-content :global(.hljs-deletion) {
    color: var(--link, #7de8a4);
  }
  .post-content :global(.hljs-title.function_),
  .post-content :global(.hljs-title.class_),
  .post-content :global(.hljs-params) {
    color: var(--fg, #9fe8b2);
  }
  .post-content :global(.hljs-tag) {
    color: var(--dim, #4e7a5c);
  }
  .post-content :global(.hljs-tag .hljs-name) {
    color: var(--accent, #3dd97a);
  }
  .post-content :global(.hljs-tag .hljs-attr) {
    color: var(--link, #7de8a4);
  }
  .post-content :global(.hljs-emphasis) {
    font-style: italic;
  }
  .post-content :global(.hljs-strong) {
    font-weight: 700;
  }

  .post-content :global(em) {
    color: var(--fg, #9fe8b2);
  }
  .post-content :global(strong) {
    color: var(--accent2, #b7ffd0);
  }
  .post-content :global(.sidenote-ref) {
    position: relative;
    cursor: help;
  }
  .post-content :global(.sidenote-marker) {
    display: inline-flex;
    align-items: center;
    color: var(--accent, #3dd97a);
    margin-left: 0.3em;
    vertical-align: super;
    line-height: 1;
  }
  .post-content :global(.sidenote-icon) {
    width: 1em;
    height: 1em;
  }
  .post-content :global(.sidenote-content) {
    position: absolute;
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%) translateY(-8px);
    background: var(--bg2, #0c130d);
    border: 1px solid var(--border, #1b2e20);
    color: var(--fg, #9fe8b2);
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 12.5px;
    line-height: 1.5;
    width: 260px;
    max-width: 80vw;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity 0.2s ease,
      transform 0.2s ease;
    z-index: 5;
  }
  .post-content :global(.sidenote-ref:hover .sidenote-content) {
    opacity: 1;
    visibility: visible;
    transform: translateX(-50%) translateY(-12px);
  }
  .post-content :global(.ps-note) {
    margin: 24px 0;
    padding: 16px 20px;
    background: var(--bg2, #0c130d);
    border-left: 3px solid var(--accent, #3dd97a);
    border-radius: 6px;
    font-style: italic;
  }
  .post-content :global(.ps-label) {
    color: var(--accent2, #b7ffd0);
    font-weight: 700;
    font-style: normal;
    margin-bottom: 6px;
  }
  .post-full-link {
    display: inline-block;
    margin-top: 4px;
    font-size: 13px;
  }

  .library-block {
    margin-top: 10px;
    max-width: 72ch;
  }
  .library-block-books {
    width: 100%;
  }
  .library-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0 14px 0;
  }
  .filter-chip {
    border: 1px solid var(--border, #1b2e20);
    color: var(--dim, #4e7a5c);
    padding: 3px 12px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12px;
    &:hover {
      color: var(--accent2, #b7ffd0);
      background: var(--border, #1b2e20);
    }
    &.active {
      color: var(--bg, #070c08);
      background: var(--accent, #3dd97a);
      border-color: var(--accent, #3dd97a);
    }
  }
  .books-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 18px;
    max-width: 1024px;
    margin-bottom: 14px;
  }
  .book {
    display: flex;
    flex-direction: column;
    cursor: pointer;
  }
  .book-cover {
    aspect-ratio: 2 / 3;
    border-radius: 4px;
    overflow: hidden;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    border: 1px solid var(--border, #1b2e20);
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      opacity: 0;
      transition: opacity 0.4s ease;
    }
  }
  .book-title {
    color: var(--fg, #9fe8b2);
    font-size: 13px;
    font-weight: 500;
    margin-top: 8px;
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .book-author {
    color: var(--dim, #4e7a5c);
    font-size: 12px;
  }
  .book-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 4px;
  }
  .book-rating {
    color: var(--accent, #3dd97a);
    font-size: 11px;
  }
  .book-status {
    font-size: 11px;
  }
  .library-actions {
    display: flex;
    gap: 10px;
  }
  .load-more {
    display: inline-block;
    background: transparent;
    border: 1px solid var(--border, #1b2e20);
    color: var(--accent, #3dd97a);
    padding: 5px 14px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12.5px;
    font-family: inherit;
  }
  .load-more:hover {
    background: var(--border, #1b2e20);
    color: var(--accent2, #b7ffd0);
  }

  .book-detail {
    padding: 18px;
  }
  .book-detail-cover {
    width: 140px;
    aspect-ratio: 2 / 3;
    margin: 0 auto 14px auto;
    border-radius: 4px;
    overflow: hidden;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    border: 1px solid var(--border, #1b2e20);
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }
  .book-detail-title {
    color: var(--accent2, #b7ffd0);
    font-size: 15px;
    font-weight: 700;
    text-align: center;
    text-wrap: pretty;
  }
  .book-detail-author {
    color: var(--dim, #4e7a5c);
    font-size: 12.5px;
    text-align: center;
    margin-top: 4px;
    margin-bottom: 14px;
  }
  .book-detail-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    font-size: 12.5px;
    padding: 6px 0;
    border-top: 1px solid var(--border, #1b2e20);
    span:first-child {
      color: var(--dim, #4e7a5c);
    }
    span:last-child {
      color: var(--fg, #9fe8b2);
      text-align: right;
    }
  }

  .music-block {
    margin-top: 10px;
    max-width: 62ch;
  }
  .accent2-b {
    color: var(--accent2, #b7ffd0);
    font-weight: 700;
  }
  .stream-block {
    margin-top: 16px;
  }
  .stream-label {
    margin-bottom: 8px;
  }
  .open-player {
    display: inline-block;
    background: transparent;
    border: 1px solid var(--border, #1b2e20);
    color: var(--accent, #3dd97a);
    padding: 5px 14px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 12.5px;
    font-family: inherit;
  }
  .open-player:hover {
    background: var(--border, #1b2e20);
    color: var(--accent2, #b7ffd0);
  }

  .photos-block {
    margin-top: 10px;
  }
  .albums-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 14px;
    max-width: 900px;
    margin-top: 10px;
  }
  .album-card {
    cursor: pointer;
  }
  .album-cover {
    height: 130px;
    border-radius: 4px;
    overflow: hidden;
    border: 1px solid var(--border, #1b2e20);
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      opacity: 0;
      transition: opacity 0.4s ease;
    }
  }
  .album-label {
    color: var(--fg, #9fe8b2);
    font-size: 13px;
    font-weight: 500;
    margin-top: 6px;
  }
  .album-count {
    color: var(--dim, #4e7a5c);
    font-size: 12px;
  }
  .album-header {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin-bottom: 10px;
  }
  .photos-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 10px;
    max-width: 900px;
    margin-bottom: 14px;
  }
  .photo {
    height: 150px;
    border-radius: 4px;
    overflow: hidden;
    cursor: pointer;
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      opacity: 0;
      transition: opacity 0.4s ease;
    }
  }

  .viewer {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #000;
  }
  .viewer-img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
  .viewer-nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    background: rgba(0, 0, 0, 0.4);
    border: none;
    color: #fff;
    font-size: 28px;
    line-height: 1;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    cursor: pointer;
  }
  .viewer-nav:hover {
    background: rgba(0, 0, 0, 0.65);
  }
  .viewer-prev {
    left: 10px;
  }
  .viewer-next {
    right: 10px;
  }
  .viewer-counter {
    position: absolute;
    bottom: 10px;
    right: 14px;
    color: rgba(255, 255, 255, 0.8);
    font-size: 12px;
  }

  .player-wrap {
    position: absolute;
    inset: 0;
  }
  .player-wrap iframe {
    display: block;
  }

  .help-block {
    margin-top: 10px;
    font-size: 13px;
  }
  .help-row {
    display: grid;
    grid-template-columns: 190px 1fr;
    gap: 10px;
    padding: 2px 0;
    max-width: 640px;
  }
  .help-cmd {
    color: var(--accent, #3dd97a);
    cursor: pointer;
    &:hover {
      color: var(--accent2, #b7ffd0);
    }
  }

  .cow {
    margin: 8px 0 0 0;
    font-family: inherit;
    color: var(--fg, #9fe8b2);
    line-height: 1.3;
  }

  .fetch-block {
    margin-top: 10px;
    display: flex;
    gap: 24px;
    align-items: flex-start;
  }
  .fetch-art {
    margin: 0;
    font-family: inherit;
    color: var(--accent, #3dd97a);
    line-height: 1.25;
    font-size: 12px;
  }
  .fetch-info {
    font-size: 13px;
  }

  .input-line {
    display: flex;
    gap: 8px;
    align-items: baseline;
  }
  .input-line input {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: var(--fg, #9fe8b2);
    font-size: 14px;
    caret-color: var(--accent, #3dd97a);
    padding: 0;
    font-family: inherit;
  }
  .ghost {
    color: var(--dim, #4e7a5c);
    font-size: 12px;
    margin-top: 2px;
    margin-left: 2px;
  }

  .ctx-menu {
    position: fixed;
    background: var(--bg2, #0c130d);
    border: 1px solid var(--border, #1b2e20);
    border-radius: 6px;
    padding: 6px;
    z-index: 50;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.5);
    min-width: 190px;
    font-size: 13px;
  }
  .ctx-header {
    color: var(--dim, #4e7a5c);
    font-size: 11px;
    padding: 6px 10px 2px 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  .ctx-item {
    padding: 5px 10px;
    border-radius: 4px;
    cursor: pointer;
    color: var(--fg, #9fe8b2);
    &:hover {
      background: var(--border, #1b2e20);
      color: var(--accent2, #b7ffd0);
    }
  }

  .scanlines {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 40;
    background: repeating-linear-gradient(
      0deg,
      transparent 0px,
      transparent 3px,
      rgba(0, 0, 0, 0.07) 4px
    );
    mix-blend-mode: multiply;
  }

  .boot {
    position: absolute;
    inset: 0;
    background: var(--bg, #070c08);
    z-index: 60;
    padding: 40px;
    cursor: pointer;
  }
  .boot-hint {
    color: var(--dim, #4e7a5c);
    font-size: 11px;
    position: absolute;
    bottom: 24px;
    left: 40px;
  }

  @media (max-width: 640px) {
    .titlebar {
      gap: 8px;
      padding: 8px 10px;
    }
    .restart-label {
      display: none;
    }
    .restart-btn {
      padding: 4px 8px;
    }
    .theme-dots {
      display: none;
    }
    .titlebar-label {
      font-size: 11px;
    }
    .menu-item {
      padding: 3px 9px;
      font-size: 11.5px;
    }

    .scroll {
      padding: 14px 12px 40vh 12px;
    }

    .entry-title {
      font-size: 20px;
    }
    .entry-title-row {
      gap: 8px;
    }

    .avatar {
      width: 88px;
      height: 88px;
    }
    .home-block {
      gap: 14px;
    }
    .home-bio {
      max-width: 100%;
    }

    .project-card {
      width: 100%;
    }

    .post-row {
      grid-template-columns: 80px 1fr;
      gap: 8px;
    }
    .post-page-title {
      font-size: 21px;
    }

    .books-grid {
      grid-template-columns: repeat(auto-fill, minmax(105px, 1fr));
      gap: 12px;
    }

    .albums-grid {
      grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
      gap: 10px;
    }
    .album-cover {
      height: 100px;
    }
    .photos-grid {
      grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
      gap: 8px;
    }
    .photo {
      height: 100px;
    }

    .help-row {
      grid-template-columns: 130px 1fr;
    }

    .fetch-block {
      flex-direction: column;
      gap: 10px;
    }

    .viewer-nav {
      width: 34px;
      height: 34px;
      font-size: 22px;
    }

    .boot {
      padding: 20px;
    }
    .boot-hint {
      bottom: 14px;
      left: 20px;
    }
  }
</style>
