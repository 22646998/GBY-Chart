> **建议先安装 [GBY-Plugin Shelf 插件快捷栏](https://github.com/22646998/GBY-Plugin-Shelf/releases/latest)**，方便在 Sketch 画布右侧快速打开和切换已安装的插件。本插件也可单独使用。

# GBY-Chart · 饼图与环形图

调整内径，让同一组数据有两种表达。

**[下载 GBY-Chart v0.1.12（ZIP）](https://github.com/22646998/GBY-Chart/releases/download/v0.1.12/GBY-Chart-0.1.12.zip)**　·　适用于 macOS 上的 Sketch

![GBY-Chart v0.1.12 · 饼图与环形图面板与示例](preview.png)

**支持二次编辑。** 扇区和文字可以在 Sketch 中分开修改。选中图表组后，可以更改数据、配色、厚度和内径，再原位更新。

## 安装

1. 下载上方的 ZIP 文件并解压。
2. 双击 `GBY-Chart.sketchplugin`，在 Sketch 中确认安装。
3. 打开 Sketch 的「插件」菜单，选择「GBY-Chart」中的「立体饼图侧栏」。

选择「插件 → GBY-Chart → 关闭面板」可关闭这个插件的面板。双箭头可收起面板，其他插件和设计稿保持打开。

## 版本更新

从 v0.1.12 起，Sketch 会根据[版本信息](appcast.json)检查更新，并在有新版时提示安装。使用早期版本的用户，请先手动安装一次本页的 ZIP。

## 使用

1. 输入各项名称、数值和颜色。内径为零时生成饼图，调大内径即可得到环形图。
2. 设置厚度、高宽比和标签。点击「保存配色」即可复用当前色板，右键可删除保存的配色。
3. 选中插件生成的图表组可以原位更新。更新会重建图层，若已手工修改，建议先复制一份。

## 从源码构建

插件源码可二次编辑。修改后可自行重新打包。

[main.js](main.js) 负责与 Sketch 通信，[panel.html](panel.html) 是插件界面，[manifest.json](manifest.json) 定义菜单和命令。

下载完整仓库后，在仓库目录下运行以下命令。构建脚本只使用 Python 3 标准库。

```sh
python3 build.py
```

生成的安装包位于 `dist/GBY-Chart-0.1.12.zip`。

构建时还会生成 dist/appcast.json。发布新版时，先将 ZIP 上传到对应的 GitHub Release，再用构建生成的 JSON 更新仓库根目录的 appcast.json。如果在自己的仓库发布，请同时修改 manifest.json 中的 homepage 和 appcast 地址。
