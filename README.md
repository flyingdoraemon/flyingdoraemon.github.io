# flyingdoraemon.github.io · Monument Garden

一座融合 **Monument Valley 粉彩等距建筑美学** 与 **极简数字花园排版** 的交互式个人主页。访客需要解开三座轻量小碑（均带提示与一键跳过）来解锁关于我的三段档案：

- **碑 I · 纸笔庭院（Akari 美术馆 5×5，唯一解）** → 解锁「兴趣爱好与日常玩具」
- **碑 II · 缩影浮岛（Sizeable 风格等距微缩岛屿，缩放万物找 3 枚光石）** → 解锁「私藏解谜游戏」
- **碑 III · 光轨回廊（Linelight 风格极简线条轨道，键盘/点拖双控）** → 解锁「个人经历与 GitHub 精选项目」

## 修改个人内容

全部个人文案、教育经历、GitHub 项目卡片、解谜游戏单和联系方式集中在 [`js/profile-data.js`](js/profile-data.js) 中，无需任何构建工具，改完提交即可由 GitHub Pages 直接发布。

## 本地预览

```bash
python3 -m http.server 8765
# 打开 http://localhost:8765
```
