export interface ExtraLink {
  label: string;
  url: string;
}

export interface CompetitionItem {
  tag: string;
  title: string;
  desc: string;
  url: string;
  extraLink?: ExtraLink;
}

export interface CompetitionGroup {
  group: string;
  columns: 2 | 3;
  items: CompetitionItem[];
}

export interface GameItem {
  name: string;
  iconKey: string;
  url?: string;
}

export interface GameCategory {
  group: string;
  items: GameItem[];
}

export interface TimelineItem {
  period: string;
  role: string;
  note: string;
}

export interface ProjectItem {
  name: string;
  tag: string;
  desc: string;
  spoiler?: string;
  url: string;
}

export interface ProfileData {
  handle: string;
  heroSubtitle: string;
  competitions: CompetitionGroup[];
  gameCategories: GameCategory[];
  unlockNotes: {
    akari: string;
    sizeableDiscussionsUrl: string;
    linelight: string;
  };
  turtleEasterEgg: {
    badge: string;
    title: string;
    desc: string;
  };
  timeline: TimelineItem[];
  projects: ProjectItem[];
  contact: {
    title: string;
    desc: string;
    githubUrl: string;
    wechatQrUrl: string;
  };
}

/**
 * 个人主页唯一数据源 — 修改文案、经历、项目、游戏单或链接只需改这一处。
 */
export const PROFILE_DATA: ProfileData = {
  handle: "flyingdoraemon",
  heroSubtitle: "「解谜可以很简单，但要好玩。」",

  /* 碑 I · Akari 解锁：Puzzle Hunt（一行 3 列细线索引）& CTF */
  competitions: [
    {
      group: "Puzzle Hunt",
      columns: 3,
      items: [
        {
          tag: "2025",
          title: "CCBC 16",
          desc: "密码菌古典密码解谜寻宝 · 存档题库",
          url: "https://ccbc16.cipherpuzzles.com/",
        },
        {
          tag: "2026",
          title: "CCBC 17",
          desc: "密码菌年度 Puzzle Hunt · 开放浏览",
          url: "https://ccbc17.cipherpuzzles.com/",
          extraLink: { label: "历届总存档", url: "https://archive.cipherpuzzles.com/" },
        },
        {
          tag: "2026",
          title: "P&KU 3（中）",
          desc: "北大解谜协会 · 囚于??的七日谈（中）",
          url: "https://pnku3-playground.pkupuzzle.art/",
          extraLink: {
            label: "Puzzles Wiki",
            url: "https://www.puzzles.wiki/wiki/Puzzle_and_Key_Universe_3_(Part_2)",
          },
        },
        {
          tag: "2025",
          title: "Galactic Puzzle Hunt 2025",
          desc: "GPH 2025 官方题库存档",
          url: "https://2025.galacticpuzzlehunt.com/archive",
        },
        {
          tag: "2025",
          title: "USTC Puzzle Hunt（US-TC）",
          desc: "中科大推理协会线上解谜寻宝",
          url: "https://us-tc.top/",
          extraLink: {
            label: "Puzzles Wiki",
            url: "https://www.puzzles.wiki/wiki/Unity_Sanity_-_Treasure_Chase",
          },
        },
      ],
    },
    {
      group: "CTF",
      columns: 2,
      items: [
        {
          tag: "2024",
          title: "GeekGame 2024 · 京华杯",
          desc: "第 4 届 PKU GeekGame / THUCTF · 题面与官方/选手题解存档",
          url: "https://github.com/PKU-GeekGame/geekgame-4th",
        },
        {
          tag: "2025",
          title: "GeekGame 2025 · 京华杯",
          desc: "第 5 届 PKU GeekGame / THUCTF · 题面与官方/选手题解存档",
          url: "https://github.com/PKU-GeekGame/geekgame-5th",
        },
      ],
    },
  ],

  /* 碑 II · Sizeable 解锁：喜欢玩的游戏 */
  gameCategories: [
    {
      group: "像素 · 四幻神",
      items: [
        { name: "Minecraft", iconKey: "mc" },
        { name: "Terraria", iconKey: "tr" },
        { name: "Don't Starve", iconKey: "dst" },
        { name: "Stardew Valley", iconKey: "stardew" },
      ],
    },
    {
      group: "解谜",
      items: [
        { name: "Rusty Lake", iconKey: "rustylake" },
        { name: "Gorogoa", iconKey: "gorogoa" },
        { name: "Monument Valley", iconKey: "mv" },
        { name: "Linelight", iconKey: "linelight" },
        { name: "Sizeable", iconKey: "sizeable" },
        { name: "ibb & obb", iconKey: "ibbobb" },
        { name: "Öoo", iconKey: "ooo" },
        { name: "纸笔解谜", iconKey: "paper" },
        { name: "Islands of Insight", iconKey: "insight" },
        { name: "GRIS", iconKey: "gris" },
        { name: "The Last Campfire", iconKey: "campfire" },
        { name: "后室系列", iconKey: "backrooms" },
        { name: "Pikuniku", iconKey: "pikuniku" },
        { name: "Portal 系列", iconKey: "portal" },
      ],
    },
    {
      group: "音游",
      items: [
        { name: "Arcaea", iconKey: "arcaea" },
        { name: "Deemo", iconKey: "deemo" },
        { name: "Cytus", iconKey: "cytus" },
        { name: "Phigros", iconKey: "phigros" },
        { name: "Muse Dash", iconKey: "musedash" },
        { name: "Project SEKAI", iconKey: "pjsk" },
        { name: "舞萌 DX", iconKey: "maimai" },
        { name: "太鼓达人", iconKey: "taiko" },
      ],
    },
    {
      group: "其他",
      items: [
        { name: "戴森球计划", iconKey: "dsp" },
        { name: "底特律：变人", iconKey: "detroit" },
        { name: "森林", iconKey: "forest" },
        { name: "森林之子", iconKey: "sotf" },
        { name: "几何冲刺", iconKey: "gd" },
        { name: "精灵与森林 · 精灵与萤火意志", iconKey: "ori" },
        { name: "幻兽帕鲁", iconKey: "palworld" },
        { name: "糖豆人", iconKey: "fallguys" },
      ],
    },
  ],

  /* 碑 I / II / III 解锁后底部寄语 */
  unlockNotes: {
    akari: "如果你也是谜题的爱好者，欢迎交流！",
    sizeableDiscussionsUrl: "https://github.com/flyingdoraemon/flyingdoraemon.github.io/discussions",
    linelight:
      "如果有任何想聊的欢迎找我！任何内容都可以（游戏 / 旅游 / 音乐 / AI / 运动等等！），我们约饭 / 约 coffee chat / 线上都可以！如果你聊得开心我可以请你好吃的 or 好喝的！",
  },

  /* 碑 II 隐藏彩蛋 · Seasons 四季岛小乌龟 🐢 */
  turtleEasterEgg: {
    badge: "SECRET · 🐢",
    title: "你找到了隐藏的小乌龟",
    desc: "这是 Sizeable Level 1-5: Seasons，是一个我非常喜欢的小游戏！",
  },

  /* 碑 III · Linelight 解锁：编年史个人经历 & 公开 GitHub 仓库 */
  timeline: [
    {
      period: "2020.09 – 2025.06",
      role: "某个不知名985的绝版软件工程专业",
      note: "",
    },
    {
      period: "2025.09 – 2028.06",
      role: "某个知名985的网络安全专业",
      note: "",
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
      name: "MaaBaseOptimizer",
      tag: "Python",
      desc: "明日方舟基建跨房间 0-1 整数规划排班器与 72 小时离散事件模拟器。",
      url: "https://github.com/flyingdoraemon/MaaBaseOptimizer",
    },
    {
      name: "research-coding-skills",
      tag: "Python · Agent",
      desc: "科研与开发 Agent 技能套件，聚合 9 个上游仓库、支持跨设备一键安装。",
      url: "https://github.com/flyingdoraemon/research-coding-skills",
    },
    {
      name: "IBEET-LBA",
      tag: "Python · Java",
      desc: "带等值测试与位置访问控制的身份基加密双构造参考实现与多端基准测试。",
      spoiler: "这是我糊弄的论文，虽然我做了实验，但我不知道做了什么。",
      url: "https://github.com/flyingdoraemon/IBEET-LBA",
    },
  ],

  contact: {
    title: "保持联系",
    desc: "欢迎交流解谜、Puzzle Hunt / CTF、音游、AI 工具或密码学。",
    githubUrl: "https://github.com/flyingdoraemon",
    wechatQrUrl: "/assets/wechat-qr.png",
  },
};
