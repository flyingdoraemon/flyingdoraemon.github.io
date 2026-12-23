/**
 * 个人主页内容配置文件 — 所有文案、项目、兴趣、游戏单、彩蛋与联系方式集中在此维护。
 * 标注 [可替换] 的条目可直接按个人实际情况修改。
 */
window.PROFILE_DATA = {
  handle: "flyingdoraemon",
  heroTag: "FLYINGDORAEMON · MONUMENT GARDEN",
  heroSubtitle:
    "9本9硕 · 字节跳动研发实习刚毕业。平时写密码学与后端/AI Agent，业余沉迷各种精巧的解谜游戏和顺手的小工具。相信「解谜可以很简单，但要好玩」。",
  chips: [
    "🎓 9本9硕",
    "💼 字节跳动 · 研发实习",
    "🔐 密码学 × AI Agent",
    "🧩 独立解谜原型折腾中",
  ],
  bentoStats: [
    { k: "EDUCATION", v: "9本9硕", s: "信息安全 / 密码学 × 软件工程" },
    { k: "RECENTLY", v: "字节跳动 · 实习毕业", s: "AI Native 工程与业务研发" },
    { k: "FAVORITE MOTTO", v: "简单，但要好玩", s: "解谜与做工具的共同品味" },
    { k: "GITHUB", v: "@flyingdoraemon", s: "算法工具 · Skills · 解谜实验" },
  ],

  /* 碑 I · Akari 解锁：兴趣爱好 & 业余玩具 */
  hobbiesUnlockTitle: "兴趣爱好与业余玩具已点亮",
  hobbiesIntro:
    "敲完业务代码之后，大部分精力都花在了「把好玩的小想法做成能运行的东西」和「拆解精巧的谜题机制」上。",
  hobbies: [
    {
      icon: "🧩",
      tag: "Puzzle Design",
      title: "纸笔逻辑谜题 & 独立解谜实验",
      desc: "喜欢 Akari、Nonogram 等规则极简但推导丝滑的纸笔谜题；业余在写单文件解谜实验《水边练习册》，专注研究「玩家在哪一秒真正产生了发现」。",
    },
    {
      icon: "♟️",
      tag: "Arknights",
      title: "明日方舟 & 运筹优化狂热",
      desc: "不仅日常打方舟，还顺手给罗德岛基建写了 0-1 整数规划排班器 MaaBaseOptimizer，把跨房间干员调度和 72 小时离散事件模拟跑通了。",
    },
    {
      icon: "🐱",
      tag: "macOS & 音游",
      title: "音游（Arcaea）与桌面小玩具",
      desc: "写过一个零第三方依赖的 Swift 原生 macOS 菜单栏键鼠桌宠 SayaBongo，自带「咲弥 Saya」同人皮肤，敲代码时会在屏幕上同步打字。",
    },
    {
      icon: "🤖",
      tag: "AI Agent",
      title: "AI Coding Workflow & Skills",
      desc: "热衷把科研、写作与工程实践沉淀成可复用的 Agent Skills 和工作流工具，让 AI 真正融入顺手的日常开发环境。",
    },
    {
      icon: "🔐",
      tag: "Cryptography",
      title: "密码学与底层系统",
      desc: "读过现代密码学、做过可问责门限变色龙哈希与双线性群加密实现，也喜欢在空闲时手撸 CS336 / xv6 / BusTub 这类硬核底层项目。",
    },
    {
      icon: "☕",
      tag: "Life [可替换]",
      title: "约饭、Coffee Chat 与漫游",
      desc: "欢迎聊解谜游戏设计、AI Agent 工程实践、密码学/读研或任何好玩的新点子——线下约饭/喝咖啡，或者线上闲聊都随时欢迎！",
    },
  ],

  /* 碑 II · Sizeable 解锁：私藏解谜游戏单 */
  gamesUnlockTitle: "私藏解谜游戏书架已升起",
  gamesIntro:
    "这里放了几款对我审美和机制设计启发最大的解谜游戏（你刚刚玩的三个小机关，也分别致敬了其中的 Daily Akari、Sizeable 与 Linelight）——欢迎同好互相安利！",
  games: [
    {
      icon: "🖼️",
      tag: "视觉错位",
      title: "Gorogoa（画中世界）",
      desc: "四格手绘插画通过拖拽、缩放与叠合拼出意想不到的因果关系。开头「窗框换位与叠放」的引导堪称教科书级发现设计。",
    },
    {
      icon: "🏛️",
      tag: "空间叙事",
      title: "Monument Valley（纪念碑谷）",
      desc: "埃舍尔不可能建筑与柔和粉彩光影的完美结合——这个个人主页的视觉语言也是在向它致敬。",
    },
    {
      icon: "✨",
      tag: "极简机制",
      title: "Linelight",
      desc: "没有一句文字教程，仅靠几条发光的线条、开关与敌友转换的光段，就构建出极度优雅的节奏感和「原来如此」的瞬间。",
    },
    {
      icon: "🏝️",
      tag: "3D 微缩",
      title: "Sizeable",
      desc: "在巴掌大的 3D 低多边形微缩浮岛里旋转视角、放大缩小月亮、海贝和树云，触发俏皮的物理连锁（每一关还藏着一只小乌龟 🐢）。",
    },
    {
      icon: "🤝",
      tag: "双人协作",
      title: "ibb & obb",
      desc: "重力倒置的双人平台解谜，最迷人的地方在于「先跳过去的人折返托举另一人」，让协作不只是同步按按钮。",
    },
    {
      icon: "🌊",
      tag: "个人实验",
      title: "水边练习册（自研原型）",
      desc: "自己折腾的三个无文字单文件交互小景《合鸣》《夜泊》《飞白》，持续探索「低门槛但有回味」的极简交互。",
    },
  ],

  /* 碑 II 隐藏彩蛋 · 小乌龟 🐢 */
  turtleEasterEgg: {
    badge: "SECRET · 隐藏小乌龟",
    title: "🐢 你竟然真的把浮岛转到背面找到了它！",
    desc: "致敬 Sizeable 每一关必藏一只小乌龟的传统——这里的神秘彩蛋内容预留中 [待后续设计：可以放一首私藏歌单、一句加密小谜语、或者一个小游戏直通入口]。先给你颁一枚「真·解谜玩家」勋章！",
  },

  /* 碑 III · Linelight 解锁：个人经历 & GitHub 精选项目 */
  expUnlockTitle: "个人经历与 GitHub 精选项目已展开",
  timeline: [
    {
      period: "学历背景",
      role: "9本9硕 · 计算机 / 密码学方向",
      note: "本科主修信息安全/密码学，硕士阶段深耕密码学协议与工程系统，保持对算法与前沿 AI 的好奇。",
    },
    {
      period: "字节跳动 · 实习经历",
      role: "研发实习生（Last Day 毕业中）",
      note: "深入真实业务研发与 AI Native 工程交付实践，认识了一群特别纯粹且靠谱的伙伴。",
    },
    {
      period: "下一站 [可替换]",
      role: "持续 Build & 探索中",
      note: "回校推进毕业论文与个人项目，继续在 AI Agent、系统工程和独立解谜游戏之间自由穿梭。",
    },
  ],
  projects: [
    {
      icon: "♟️",
      name: "MaaBaseOptimizer",
      visibility: "Public · Python",
      isPrivate: false,
      desc: "面向明日方舟基建的本地排班分析器：用 0-1 整数规划（PuLP/CBC）做跨房间全局协调优化，而非单设施贪心，内置 72 小时 A/B 班次与心情离散事件模拟器。",
      url: "https://github.com/flyingdoraemon/MaaBaseOptimizer",
    },
    {
      icon: "🧰",
      name: "research-coding-skills",
      visibility: "Public · Python / Agent",
      isPrivate: false,
      desc: "个人科研与开发 Agent 技能套件：通过 Git submodule 聚合 9 个上游仓库、385 个可选技能与 53 个核心默认技能，支持跨设备一键安装与自检。",
      url: "https://github.com/flyingdoraemon/research-coding-skills",
    },
    {
      icon: "🔐",
      name: "IBEET-LBA",
      visibility: "Public · Python + Java",
      isPrivate: false,
      desc: "带等值测试与位置访问控制的身份基加密双构造参考实现（Charm + JPBC），覆盖 PC / Server / 移动端六大核心算法基准评测。",
      url: "https://github.com/flyingdoraemon/IBEET-LBA",
    },
    {
      icon: "🌊",
      name: "水边练习册 (puzzle-lab)",
      visibility: "Private Lab · HTML5",
      isPrivate: true,
      desc: "个人解谜游戏研究与单文件 Web 原型实验室：包含《合鸣》《夜泊》《飞白》三个零依赖互动小景与试玩复盘笔记。",
      url: "",
    },
    {
      icon: "🐱",
      name: "SayaBongo",
      visibility: "Private Lab · Swift / macOS",
      isPrivate: true,
      desc: "简洁无第三方依赖的原生 macOS 菜单栏键鼠桌宠，支持自适应键鼠/纯键盘双手姿态与自定义皮肤导出导入。",
      url: "",
    },
    {
      icon: "⚙️",
      name: "AI Native Workflow 手册",
      visibility: "Private Notes · 18 章",
      isPrivate: true,
      desc: "系统沉淀从 0 搭建多 Agent 研发交付工作流、状态机引擎与防假绿自愈机制的实战笔记与故障实验。",
      url: "",
    },
  ],

  /* 页脚联络信息 */
  contact: {
    title: "很高兴在这里遇见你 👋",
    desc: "无论你想聊解谜游戏、AI Agent 工作流、密码学与读研，还是单纯交个朋友约杯咖啡，都随时欢迎来找我玩。",
    githubUrl: "https://github.com/flyingdoraemon",
    wechatDisplay: "微信：见帖子二维码 [可替换]",
  },
};
