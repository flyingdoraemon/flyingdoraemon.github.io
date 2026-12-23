/**
 * 个人主页内容配置文件 — 精简去重版，所有文案/链接均可直接在此调整。
 * hobbies / games 的 url 填上链接后卡片会自动变成可点击外链。
 */
window.PROFILE_DATA = {
  handle: "flyingdoraemon",
  heroSubtitle: "「解谜可以很简单，但要好玩。」三座小碑背后分别藏着我的兴趣、私藏解谜游戏和个人经历。",

  /* 碑 I · Akari 解锁：兴趣爱好（精简卡片，预留 url 字段方便后续挂链接） */
  hobbies: [
    { icon: "🧩", tag: "Puzzle", title: "纸笔逻辑 & 解谜游戏", desc: "偏爱规则简洁、推导流畅的小巧谜题。", url: "" },
    { icon: "♟️", tag: "Game", title: "明日方舟", desc: "基建排班爱好者。", url: "https://github.com/flyingdoraemon/MaaBaseOptimizer" },
    { icon: "🎵", tag: "Rhythm", title: "Arcaea 音游", desc: "偶尔顺手做点同人小玩具。", url: "" },
    { icon: "🤖", tag: "AI", title: "AI Coding & Skills", desc: "折腾顺手的日常开发工具链。", url: "https://github.com/flyingdoraemon/research-coding-skills" },
    { icon: "🔐", tag: "Crypto", title: "密码学 & 底层系统", desc: "喜欢看协议设计和扎实的基础系统。", url: "https://github.com/flyingdoraemon/IBEET-LBA" },
    { icon: "☕", tag: "Life", title: "约饭 & Coffee Chat", desc: "欢迎线上线下随便聊聊。", url: "" },
  ],

  /* 碑 II · Sizeable 解锁：私藏解谜游戏（可继续调整或加 Steam/主页链接） */
  games: [
    { icon: "🖼️", tag: "视觉错位", title: "Gorogoa（画中世界）", desc: "四格手绘插画拖拽叠合，把「发现」做得极其干净。", url: "" },
    { icon: "🏛️", tag: "空间叙事", title: "Monument Valley（纪念碑谷）", desc: "不可能建筑与温柔的几何美学。", url: "" },
    { icon: "✨", tag: "极简机制", title: "Linelight", desc: "一根发光的线、零文字教程，却有源源不断的巧思。", url: "" },
    { icon: "🏝️", tag: "3D 微缩", title: "Sizeable", desc: "旋转浮岛、缩放万物触发连锁，每关还藏着一只小乌龟。", url: "" },
    { icon: "🤝", tag: "双人协作", title: "ibb & obb", desc: "重力倒置的双人配合，折返托举的设计令人拍案。", url: "" },
  ],

  /* 碑 II 隐藏彩蛋 · 月球背面小乌龟 🐢 */
  turtleEasterEgg: {
    badge: "SECRET · 🐢",
    title: "你在月球背面找到了隐藏小乌龟！",
    desc: "致敬 Sizeable 海滩关藏在月球背面的小乌龟——彩蛋内容待设计，敬请期待。",
  },

  /* 碑 III · Linelight 解锁：个人经历 & 公开 GitHub 仓库 */
  timeline: [
    {
      period: "教育背景",
      role: "9本9硕 · 本科软件工程",
      note: "硕士阶段研究密码学与系统安全方向。",
    },
    {
      period: "2026.01 – 2026.03",
      role: "阶跃星辰 · 模型评测实习生",
      note: "大模型能力评测与实验分析。",
    },
    {
      period: "2026.08 – 2026.12",
      role: "字节跳动 · 研发实习生",
      note: "业务研发与 AI Native 工程交付实践。",
    },
  ],

  /* 只保留公开仓库，不列 Private Lab */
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
    desc: "欢迎交流解谜游戏、AI 工具、密码学，或者单纯约杯咖啡。",
    githubUrl: "https://github.com/flyingdoraemon",
    wechatDisplay: "微信见帖子二维码",
  },
};
