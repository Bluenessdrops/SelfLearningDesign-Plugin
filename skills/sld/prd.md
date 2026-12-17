# 需求与原型制作

只依据本轮 PRD 库的 `SKILL.md` 与适用引用执行。保留需求表达所需的文字、状态及标注，不套用正式 UI 的定调、留白、批量延展或审美验收。下列命令均在原工作目录使用本技能脚本并附加同一会话参数。

1. 用 `source prd` 取得带 `prd:` 的版本。执行 `start prd 产品名 fileKey|new|local board --pin=prd:提交号`。只制作需求文档用 `start prd 产品名 local document --pin=prd:提交号`。已有任务先查 `status`。
2. 逐段完整阅读，再用 `read 尾码` 确认并取下一段。截断时运行 `read` 重取。禁止自动提取尾码。按入口规则逐项执行 `add doc "相对路径.md" [章节号...]`，每次读完再继续。章节按二级标题从 1 计数。绘制原型必须选读该库的原型绘制规则。只读相关章节与直接依赖。
3. 用 `plan "需求依据" "交付范围、业务约束与待确认项" "验收方法"` 记录本轮计划。操作 Figma 时遵循客户端工具规定。use_figma 的 description 起始标记分别是 `[SLD:read]` 和 `[SLD:prd]`，查询和写入分开。新文件创建后 `bind 实际fileKey`。未自动跟踪的本地修改用 `change "范围"` 登记。结果不明先只读核实再 `reconcile "依据"`。
4. 每次改完执行 `add review "本库验收文档相对路径.md"` 并读完。验收要求仅在入口或已配清单时用 `add review`。核对该版本的实际内容，用 `evidence structure "检查范围和结果"` 记录。需求板还需 `evidence render "截图与检查结果"`。有 Figma 写入回执时须取得同文件本版结构查询和 get_screenshot 回执。纯文档不用截图。
5. 运行 `finish 通过|不通过|未验证|不适用 "证据或缺口"`。证据不足不得标通过。用户取消或切换任务用 `cancel "依据"`，不会回滚已做的修改。
