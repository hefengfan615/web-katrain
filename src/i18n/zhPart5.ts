// Simplified-Chinese UI dictionary, part 5: long explanatory paragraphs.
const mirrorGoText =
  "Watches for mirror go and breaks the symmetry when it sees it — taking the "
  + "centre"
  + " point, or leaning on an opponent stone already sitting there. Plays its normal game otherwise.";

export const ZH_PART5: Record<string, string> = {
  "A problem alone in the corner looks like an almost empty board, and the engine reads it that way. This walls the problem off and settles the rest of the board, so life and death is the only thing left to decide — added as a new node, with the bare problem still in the tree.": "角落里孤零零的一道题看起来几乎像空棋盘，引擎也会这样理解。此功能会把题目围起来，并安定棋盘其余部分，让死活成为唯一需要判断的事——结果作为一个新节点加入，原始题目仍保留在手顺树中。",
  "Auto tries UTF-8, then Korean. If names look wrong, choose the file’s language and import again. GIB and NGF records are saved as SGF. SGF files use their own encoding.": "自动模式会先尝试 UTF-8，再尝试韩语编码。如果名字显示异常，请选择文件语言后重新导入。GIB 和 NGF 记录会保存为 SGF。SGF 文件使用其自身编码。",
  "Coach keeps the review to move quality and plain-language guidance. Pro adds win rate, score, visits, policy and the engine's own detail everywhere. The same switch sits at the top of the Analysis panel.": "教练模式只保留着法质量和通俗指导。职业模式会在各处显示胜率、目差、访问数、策略以及引擎自身的细节。同样的开关位于分析面板顶部。",
  "Defaults to engine Visits (": "默认为引擎访问数（",
  "Download only browser-sized weights, then use \"Upload Weights\" above. Saved browser uploads use IndexedDB; large b28/b40 weights are for native KataGo, not this browser engine.": "请只下载适合浏览器大小的权重，然后使用上方的“上传权重”。已保存的浏览器上传使用 IndexedDB；大型 b28/b40 权重适用于原生 KataGo，而非此浏览器引擎。",
  "Drag the four corners onto the board's outside lines, then Auto trace. A photo taken at an angle needs this; one taken square to the board usually does not.": "将四个角拖到棋盘外侧线上，然后使用自动描迹。斜角度拍摄的照片需要这样做；正对棋盘拍摄的照片通常不需要。",
  "From the clock recorded in the SGF. Moves the file does not determine a time for — a renewed byo-yomi period, most often — are left out rather than counted as instant.": "来自 SGF 中记录的时钟。文件中未确定用时的着法——通常是重新开始的读秒——会被略过，而不是按瞬间落子计算。",
  "from the current game. Moves and notes stay unchanged, but restored SGF analysis will not be exported again unless you run analysis for those positions.": "来自当前对局。着法和笔记保持不变，但恢复的 SGF 分析不会再次导出，除非你重新分析那些局面。",
  "Full-strength KataGo reading the board as if one side had more search, so it keeps pressing in a handicap game instead of settling for a decided result.": "全力的 KataGo 会把棋盘理解成一方拥有更多搜索量，因此在让子局中会持续施压，而不是满足于已定的结果。",
  "How many positions the search reads per move while live analysis is on. More is stronger and slower; the presets in the Analysis panel set the same number.": "实时分析开启时，搜索每手读取的局面数。越多越强也越慢；分析面板中的预设会设置同一个数值。",
  "Increase note text size": "增大笔记字号",
  "KataGo ships both: the first imitates the profile faithfully, the second keeps the human's choice of moves but lets the search steer away from the bad ones, which plays a good deal stronger than the rank.": "KataGo 两者都提供：前者忠实模仿该棋手档案，后者保留人类的选择范围但让搜索避开坏棋，因此比该段位强不少。",
  "KataGo's rootPolicyTemperature. Above 1 flattens the policy at the root so the search looks at more moves; 1 leaves it alone. Unlike wide root noise it adds nothing random, and it never changes the policy that is reported.": "KataGo 的 rootPolicyTemperature。大于 1 会拉平根节点的策略，让搜索考虑更多着法；1 表示不改变。与根节点宽噪声不同，它不引入随机性，也从不改变所报告的策略。",
  "KaTrain-style auto-undo after analysis based on points lost. Values < 1 are treated as a probability; values ≥ 1 are treated as a max variation count.": "分析后按损失目数自动撤销的 KaTrain 式行为。小于 1 的值视为概率；大于等于 1 的值视为最大变化数。",
  "The engine plays both sides to a realistic middlegame, aiming for the score you pick — practice from a position that matters instead of an empty board.": "引擎会替双方下到真实的中盘局面，并以你选择的目标目数为目标——从有意义的局面开始练习，而不是空棋盘。",
  "Under territory scoring only: takes passing off the table while a move that costs nothing is still on the board, so dame get filled rather than left for the other player. KataGo's own example configs leave this off.": "仅限数目制：当棋盘上仍有不花代价的着法时不允许停一手，因此单官会被填掉，而不是留给对手。KataGo 自带的示例配置默认关闭此项。",
  [mirrorGoText]: "检测模仿棋并在发现时打破对称——占据中心点，或靠住对手已经在那里的棋子。其他情况下正常行棋。",
  "YYYY-MM-DD": "年-月-日",
};
