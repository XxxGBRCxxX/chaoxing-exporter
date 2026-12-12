/* 索引页与链接收集的离线测例：不联网、不装浏览器
 * 运行：node tools/test-indexpage.mjs
 */
globalThis.window = globalThis;
globalThis.document = { querySelectorAll: () => [] };

await import('../lib/indexpage.js');
const { build, rowOf, clip } = globalThis.CXZ_INDEX;

let pass = 0, fail = 0;
const t = (name, ok) => { ok ? (pass++, console.log('  ok   ' + name)) : (fail++, console.log('  FAIL ' + name)); };

const model = {
  title: '第 3 章 小测',
  blocks: [
    { kind: 'section', text: '一、选择题' },
    { kind: 'question', head: ['1.', '单选题【2 分】'], stem: 'What does the speaker mean?',
      rows: [['A. 去图书馆', 'B. 回家'], ['C. 上课', 'D. 吃饭']],
      answers: [{ text: '正确答案：A', color: '15803d' }, { text: '我的答案：C', color: '2563eb' }] },
    { kind: 'question', head: ['2.', '判断题'], stem: 'The man is a teacher.',
      rows: [], answers: [{ text: '正确答案：√' }] }
  ]
};

const html = build([{ name: '第 3 章 小测', model }]);
t('产出完整 HTML', html.startsWith('<!doctype html>') && html.includes('</html>'));
t('标题进页面', html.includes('第 3 章 小测'));
t('两份统计写在副标题（1 份 / 2 题）', html.includes('1 份材料 / 2 题'));
t('分节标题在', html.includes('一、选择题'));
t('每道题一个 details', (html.match(/<details/g) || []).length === 2);
t('题号取自 head', html.includes('<span class="no">1</span>') && html.includes('<span class="no">2</span>'));
t('题型取自 head', html.includes('单选题') && html.includes('判断题'));
t('选项渲染了', html.includes('去图书馆') && html.includes('吃饭'));
t('答案渲染了', html.includes('正确答案：A') && html.includes('我的答案：C'));
t('锚点 id 唯一', html.includes('id="g0-q1"') && html.includes('id="g0-q2"'));

const r = rowOf(model.blocks[1]);
t('rowOf 抓题号/题型/题干', r.no === '1' && r.type === '单选题' && r.stem.startsWith('What does'));
t('rowOf 把两列选项拍平', r.rows.length === 2 && r.rows[0].includes('去图书馆'));

t('clip 截断加省略号', clip('x'.repeat(80), 10) === 'x'.repeat(10) + '…');
t('clip 压掉换行', clip('a\n\n  b', 50) === 'a b');
t('空模型也不炸', build([{ name: '空', model: { title: '', blocks: [] } }]).includes('0 题'));

console.log(`\n${pass}/${pass + fail} 通过`);
process.exit(fail ? 1 : 0);
