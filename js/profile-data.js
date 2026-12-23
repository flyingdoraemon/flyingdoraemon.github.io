/**
 * 个人主页内容配置文件 — 所有文案与链接集中在此维护。
 */
window.PROFILE_DATA = {
  handle: "flyingdoraemon",
  heroSubtitle: "「解谜可以很简单，但要好玩。」",

  /* 碑 I · Akari 解锁：Puzzle Hunt & CTF 赛事与题库存档 */
  competitions: [
    {
      group: "Puzzle Hunt",
      items: [
        {
          icon: "🌌",
          tag: "2025",
          title: "CCBC 16",
          desc: "密码菌古典密码解谜寻宝 · 存档题库",
          url: "https://ccbc16.cipherpuzzles.com/",
        },
        {
          icon: "🧭",
          tag: "2026",
          title: "CCBC 17",
          desc: "密码菌年度 Puzzle Hunt · 开放浏览 / 历届总存档",
          url: "https://ccbc17.cipherpuzzles.com/",
          extraLink: { label: "总存档", url: "https://archive.cipherpuzzles.com/" },
        },
        {
          icon: "🪐",
          tag: "2025",
          title: "Galactic Puzzle Hunt 2025",
          desc: "GPH 2025 官方题库存档",
          url: "https://2025.galacticpuzzlehunt.com/archive",
        },
        {
          icon: "⏳",
          tag: "2025",
          title: "USTC Puzzle Hunt（US-TC）",
          desc: "中科大推理协会线上解谜寻宝 · 官网 / Wiki",
          url: "https://us-tc.top/",
          extraLink: { label: "Puzzles Wiki", url: "https://www.puzzles.wiki/wiki/Unity_Sanity_-_Treasure_Chase" },
        },
      ],
    },
    {
      group: "CTF",
      items: [
        {
          icon: "🚩",
          tag: "2024",
          title: "GeekGame 2024 · 京华杯",
          desc: "第 4 届 PKU GeekGame / THUCTF · 题面与官方/选手题解存档",
          url: "https://github.com/PKU-GeekGame/geekgame-4th",
        },
        {
          icon: "🚩",
          tag: "2025",
          title: "GeekGame 2025 · 京华杯",
          desc: "第 5 届 PKU GeekGame / THUCTF · 题面与官方/选手题解存档",
          url: "https://github.com/PKU-GeekGame/geekgame-5th",
        },
      ],
    },
  ],

  /* 碑 II · Sizeable 解锁：喜欢玩的游戏（像素 / 解谜 / 音游） */
  gameCategories: [
    {
      group: "像素 · 四幻神",
      icon: "🧱",
      items: [
        { name: "Minecraft (MC)", url: "" },
        { name: "Terraria (泰拉瑞亚)", url: "" },
        { name: "Don't Starve (饥荒)", url: "" },
        { name: "Stardew Valley (星露谷物语)", url: "" },
      ],
    },
    {
      group: "解谜",
      icon: "🧩",
      items: [
        { name: "Rusty Lake（锈湖全系列）", url: "" },
        { name: "Gorogoa（画中世界）", url: "" },
        { name: "Monument Valley（纪念碑谷）", url: "" },
        { name: "Linelight", url: "" },
        { name: "Sizeable", url: "" },
        { name: "ibb & obb", url: "" },
        { name: "Öoo", url: "" },
        { name: "纸笔解谜（Akari / Nonogram）", url: "" },
      ],
    },
    {
      group: "音游",
      icon: "🎵",
      items: [
        { name: "Arcaea", url: "" },
        { name: "Deemo", url: "" },
        { name: "Cytus", url: "" },
        { name: "Phigros", url: "" },
        { name: "Muse Dash", url: "" },
        { name: "Project SEKAI (PJSK)", url: "" },
        { name: "maimai（舞萌 DX）", url: "" },
        { name: "太鼓达人", url: "" },
      ],
    },
  ],

  /* 碑 II 隐藏彩蛋 · 月球背面小乌龟 🐢 */
  turtleEasterEgg: {
    badge: "SECRET · 🐢",
    title: "你在月球背面找到了隐藏小乌龟！",
    desc: "致敬 Sizeable 海滩关藏在月球背面的小乌龟——彩蛋内容待后续设计。",
  },

  /* 碑 III · Linelight 解锁：个人经历 & 公开 GitHub 仓库 */
  timeline: [
    {
      period: "教育背景",
      role: "本科 · 软件工程 / 硕士在读",
      note: "密码学与信息安全方向研究。",
    },
    {
      period: "2026.01 – 2026.03",
      role: "阶跃星辰 · 模型评测实习生",
      note: "大模型能力评测与实验分析。",
    },
    {
      period: "2026.08 – 2026.12",
      role: "字节跳动 · 研发实习生",
      note: "业务研发与 AI Native 工程实践。",
    },
  ],

  projects: [
    {
      icon: "♟️",
      name: "MaaBaseOptimizer",
      tag: "Python",
      desc: "明日方舟基建跨房间 0-1 整数规划排班器与 72 小时离散事件模拟器。",
      url: "https://github.com/flyingdoraemon/MaaBaseOptimizer",
    },
    {
      icon: "🧰",
      name: "research-coding-skills",
      tag: "Python · Agent",
      desc: "科研与开发 Agent 技能套件，聚合 9 个上游仓库、支持跨设备一键安装。",
      url: "https://github.com/flyingdoraemon/research-coding-skills",
    },
    {
      icon: "🔐",
      name: "IBEET-LBA",
      tag: "Python · Java",
      desc: "带等值测试与位置访问控制的身份基加密双构造参考实现与多端基准测试。",
      url: "https://github.com/flyingdoraemon/IBEET-LBA",
    },
  ],

  contact: {
    title: "保持联系 👋",
    desc: "欢迎交流解谜、Puzzle Hunt / CTF、音游、AI 工具或密码学。",
    githubUrl: "https://github.com/flyingdoraemon",
    /* 放入你的微信二维码图片路径（例如 ./assets/wechat-qr.png）或图床直链即可直接跳转/展示 */
    wechatQrUrl: "./assets/wechat-qr.png",
  },
};
