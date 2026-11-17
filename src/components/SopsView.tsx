import { useRef, useState } from 'react';
import { Modal } from './Common';
import { fmtShort, nowIso, uid } from '../utils';
import type { Sop } from '../types';

interface Props {
  sops: Sop[];
  notify: (message: string) => void;
  add: <T,>(collection: 'sops', item: unknown) => Promise<T | null>;
  patch: <T,>(collection: 'sops', id: string, changes: unknown) => Promise<T | null>;
  remove: (collection: 'sops', id: string) => Promise<boolean>;
}

const EXAMPLE = {
  name: '每日学习 SOP',
  trigger: '每天 20:00 坐到桌前',
  steps: [
    '打开昨天的笔记，找到上次停下的位置',
    '只啃一个知识点，专注学 25 分钟',
    '立刻练 15 分钟，做出一个小结果',
    '写 3 行笔记，标好进度后收工',
  ],
  doneWhen: '笔记多了 3 行，并且练习有产出',
};

export default function SopsView({ sops, notify, add, patch, remove }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Sop | 'new' | null>(null);
  const [form, setForm] = useState({ name: '', trigger: '', steps: '', doneWhen: '' });
  const [error, setError] = useState('');
  const stepQueue = useRef<Record<string, Promise<Sop | null> | undefined>>({});

  const totalRuns = sops.reduce((sum, sop) => sum + (sop.runCount || 0), 0);

  function queueStep(sop: Sop, task: (last: Sop | null) => Promise<Sop | null>): Promise<Sop | null> {
    const previous = (stepQueue.current[sop.id] ?? Promise.resolve<Sop | null>(null)).catch(() => null);
    const run = previous.then(task);
    stepQueue.current[sop.id] = run;
    return run;
  }

  function openEditor(sop?: Sop, useExample = false) {
    const preset = useExample ? EXAMPLE : sop;
    setEditing(sop || 'new');
    setError('');
    setForm({
      name: preset?.name || '', trigger: preset?.trigger || '',
      steps: preset ? preset.steps.join('\n') : '', doneWhen: preset?.doneWhen || '',
    });
  }

  async function saveEditor(event: React.FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    const trigger = form.trigger.trim();
    const doneWhen = form.doneWhen.trim();
    const steps = form.steps.split('\n').map((step) => step.trim()).filter(Boolean);
    if (!name) return setError('先给这张流程卡起个名字。');
    if (!trigger) return setError('写一个明确的触发时间或场景。');
    if (steps.length < 3 || steps.length > 6) return setError(`步骤需要 3–6 行：每行一步，现在写了 ${steps.length} 步。`);
    if (!doneWhen) return setError('补一句完成标准，知道什么时候可以收工。');

    const now = nowIso();
    if (editing && editing !== 'new') {
      const saved = await queueStep(editing, () => patch('sops', editing.id, {
        name, trigger, steps, doneWhen,
        version: editing.version + 1, checkedSteps: [], updatedAt: now,
      }));
      if (!saved) return;
      notify(`已保存，流程升级到 v${editing.version + 1}`);
    } else {
      const saved = await add('sops', {
        id: uid(), name, trigger, steps, doneWhen, version: 1, runCount: 0,
        lastCompletedAt: null, checkedSteps: [], createdAt: now, updatedAt: now,
      });
      if (!saved) return;
      notify('新的 SOP 已建好，接下来照着走');
    }
    setEditing(null);
  }

  async function toggleStep(sop: Sop, index: number, checked: boolean) {
    await queueStep(sop, (last) => {
      const base = last?.checkedSteps ?? sop.checkedSteps;
      const next = new Set(base);
      if (checked) next.add(index); else next.delete(index);
      return patch('sops', sop.id, { checkedSteps: Array.from(next).sort((a, b) => a - b) });
    });
  }

  async function clearSteps(sop: Sop) {
    await queueStep(sop, () => patch('sops', sop.id, { checkedSteps: [] }));
  }

  async function completeRun(sop: Sop) {
    if (sop.checkedSteps.length !== sop.steps.length) return notify('还有步骤没打勾，先走完再收工');
    const saved = await queueStep(sop, () => patch('sops', sop.id, {
      runCount: sop.runCount + 1, lastCompletedAt: nowIso(), checkedSteps: [],
    }));
    if (!saved) return;
    setOpenId(null);
    notify('本次完成，执行次数 +1');
  }

  async function removeSop(sop: Sop) {
    if (!window.confirm(`删除「${sop.name}」？执行次数也会一起删除，建议先导出备份。`)) return;
    if (!await remove('sops', sop.id)) return;
    if (openId === sop.id) setOpenId(null);
    notify('已删除这张 SOP');
  }

  return (
    <section className="module-view" aria-label="个人 SOP">
      <div className="module-toolbar">
        <p className="stats-line">{sops.length ? `${String(sops.length).padStart(2, '0')} 张流程卡 / 累计执行 ${totalRuns} 次` : '还没有流程卡 / 先从一件重复的事开始'}</p>
        <button className="btn btn-primary" type="button" onClick={() => openEditor()}><span aria-hidden="true">＋</span> 新建 SOP</button>
      </div>

      <div className="sop-list">
        {sops.map((sop, index) => {
          const running = openId === sop.id;
          const done = sop.checkedSteps.length;
          return (
            <article className={`sop-card${running ? ' is-running' : ''}`} key={sop.id}>
              <div className="sop-card-top">
                <span className="sop-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <div className="sop-title-row"><h2>{sop.name}</h2><span className="version-badge">v{sop.version}</span></div>
                  <p className="sop-updated">最后修改 {fmtShort(sop.updatedAt || sop.createdAt)}</p>
                </div>
                <div className="sop-card-actions">
                  <button className="text-btn" type="button" onClick={() => openEditor(sop)}>修改</button>
                  <button className="text-btn danger" type="button" onClick={() => void removeSop(sop)}>删除</button>
                </div>
              </div>
              <dl className="sop-facts">
                <div className="sop-fact"><dt>WHEN / 触发条件</dt><dd>{sop.trigger}</dd></div>
                <div className="sop-fact"><dt>DONE / 完成标准</dt><dd>{sop.doneWhen}</dd></div>
              </dl>
              <div className="sop-run-bar">
                <div className="run-meta"><span>{sop.steps.length} 个步骤</span><span>已完成 <strong>{String(sop.runCount || 0).padStart(2, '0')}</strong> 次</span></div>
                <button className={`btn ${running ? 'btn-ghost' : 'btn-secondary'}`} type="button" aria-expanded={running} onClick={() => setOpenId(running ? null : sop.id)}>
                  {running ? '收起流程 ↑' : '开始执行 →'}
                </button>
              </div>
              {running && (
                <div className="sop-runner">
                  <div className="runner-heading"><h3>本次执行</h3><span className="run-progress">{String(done).padStart(2, '0')} / {String(sop.steps.length).padStart(2, '0')}</span></div>
                  <ol className="step-list">
                    {sop.steps.map((step, stepIndex) => (
                      <li className={`step-item${sop.checkedSteps.includes(stepIndex) ? ' is-checked' : ''}`} key={stepIndex}>
                        <label>
                          <input type="checkbox" checked={sop.checkedSteps.includes(stepIndex)} aria-label={`步骤 ${stepIndex + 1}：${step}`} onChange={(e) => void toggleStep(sop, stepIndex, e.target.checked)} />
                          <span className="step-text">{step}</span>
                        </label>
                      </li>
                    ))}
                  </ol>
                  <div className="run-complete-bar">
                    <p className="last-run">{sop.lastCompletedAt ? `上次完成：${fmtShort(sop.lastCompletedAt)}` : '第一次走完，就算流程真正开始运转。'}</p>
                    <div>
                      <button className="btn btn-ghost" type="button" onClick={() => void clearSteps(sop)}>清空打勾</button>
                      <button className="btn btn-primary complete-run" type="button" disabled={done !== sop.steps.length} onClick={() => void completeRun(sop)}>完成本次</button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {sops.length === 0 && (
        <div className="empty-state">
          <span className="empty-index" aria-hidden="true">00</span>
          <div>
            <p className="eyebrow">YOUR FIRST SOP</p>
            <h2>把第一件重复的事，写成流程</h2>
            <p>只要四样：名称、触发条件、3–6 个步骤、完成标准。先写粗一点，用不顺了再改。</p>
            <button className="btn btn-secondary" type="button" onClick={() => openEditor(undefined, true)}>填入学习 SOP 示例</button>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} kicker="SOP EDITOR / 流程卡" title={editing && editing !== 'new' ? '修改 SOP' : '新建 SOP'}>
        <form onSubmit={saveEditor}>
          <div className="form-field"><label htmlFor="sopName">名称</label><input id="sopName" type="text" maxLength={40} placeholder="例：每日学习 SOP" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="sopTrigger">触发条件</label><input id="sopTrigger" type="text" maxLength={100} placeholder="时间或场景信号，例：每天 20:00 坐到桌前" value={form.trigger} onChange={(e) => setForm({ ...form, trigger: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="sopSteps">执行步骤</label><textarea id="sopSteps" rows={6} placeholder={'每行一步，例如：\n打开昨天的笔记\n学 25 分钟，只啃一个知识点\n练 15 分钟\n写 3 行笔记并标进度'} value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })} /><small>每行一步，写 3–6 步；具体到不用临时做决定。</small></div>
          <div className="form-field"><label htmlFor="sopDoneWhen">完成标准</label><textarea id="sopDoneWhen" rows={2} maxLength={200} placeholder="怎样算做完？例：笔记多了 3 行，并且练习有产出" value={form.doneWhen} onChange={(e) => setForm({ ...form, doneWhen: e.target.value })} /></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>取消</button>
            <button className="btn btn-primary" type="submit">{editing && editing !== 'new' ? `保存并升级到 v${editing.version + 1}` : '保存 SOP'}</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
