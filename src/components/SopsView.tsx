import { useRef, useState } from 'react';
import { Modal } from './Common';
import { nowIso, uid } from '../utils';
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
    if (steps.length < 3 || steps.length > 6) return setError(`步骤需要 3–6 行，现在写了 ${steps.length} 行。`);
    if (!doneWhen) return setError('补一句完成标准，知道什么时候可以收工。');

    const now = nowIso();
    if (editing && editing !== 'new') {
      const saved = await queueStep(editing, () => patch('sops', editing.id, {
        name, trigger, steps, doneWhen,
        version: editing.version + 1, checkedSteps: [], updatedAt: now,
      }));
      if (!saved) return;
      notify('已保存新版本');
    } else {
      const saved = await add('sops', {
        id: uid(), name, trigger, steps, doneWhen, version: 1, runCount: 0,
        lastCompletedAt: null, checkedSteps: [], createdAt: now, updatedAt: now,
      });
      if (!saved) return;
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
    if (sop.checkedSteps.length !== sop.steps.length) return notify('还有步骤没打勾');
    const saved = await queueStep(sop, () => patch('sops', sop.id, {
      runCount: (sop.runCount || 0) + 1, lastCompletedAt: nowIso(), checkedSteps: [],
    }));
    if (!saved) return;
    setOpenId(null);
    notify('这次走完了');
  }

  async function removeSop(sop: Sop) {
    if (!window.confirm(`删除「${sop.name}」？`)) return;
    if (!await remove('sops', sop.id)) return;
    if (openId === sop.id) setOpenId(null);
  }

  return (
    <section className="module-view" aria-label="个人 SOP">
      <div className="toolbar-line">
        <span className="quiet-text">{sops.length ? `${sops.length} 张流程卡` : ''}</span>
        <button className="btn btn-primary" type="button" onClick={() => openEditor()}>新建 SOP</button>
      </div>

      <div className="sop-list">
        {sops.map((sop) => {
          const running = openId === sop.id;
          const done = sop.checkedSteps.length;
          return (
            <article className={`sop-item${running ? ' is-running' : ''}`} key={sop.id}>
              <div className="sop-head">
                <div className="sop-head-copy">
                  <h2>{sop.name}</h2>
                  <p className="sop-when">到「{sop.trigger}」的时候开始</p>
                </div>
                <div className="sop-head-actions">
                  <button className="text-btn" type="button" onClick={() => openEditor(sop)}>修改</button>
                  <button className={`btn ${running ? 'btn-ghost' : 'btn-primary'}`} type="button" aria-expanded={running} onClick={() => setOpenId(running ? null : sop.id)}>
                    {running ? '收起' : '照着做'}
                  </button>
                </div>
              </div>

              {!running && (
                <div className="sop-flow" aria-label="流程预览">
                  {sop.steps.map((step, i) => (
                    <span className="sop-flow-node" key={i} title={step}>{step}</span>
                  ))}
                </div>
              )}

              {running && (
                <div className="sop-runner">
                  <ol className="step-list">
                    {sop.steps.map((step, stepIndex) => {
                      const checked = sop.checkedSteps.includes(stepIndex);
                      return (
                        <li className={`step-item${checked ? ' is-checked' : ''}`} key={stepIndex}>
                          <label>
                            <input type="checkbox" checked={checked} aria-label={`步骤 ${stepIndex + 1}：${step}`} onChange={(e) => void toggleStep(sop, stepIndex, e.target.checked)} />
                            <span className="step-check-dot" aria-hidden="true">{checked ? '✓' : stepIndex + 1}</span>
                            <span className="step-text">{step}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ol>
                  <p className="sop-done-line">走完的标准：{sop.doneWhen}</p>
                  <div className="run-complete-bar">
                    <button className="text-btn" type="button" onClick={() => void clearSteps(sop)}>重新打勾</button>
                    <button className="btn btn-primary" type="button" disabled={done !== sop.steps.length} onClick={() => void completeRun(sop)}>完成本次</button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {sops.length === 0 && (
        <div className="blank-hero">
          <p>总有一件事你每次都在重新想：睡前怎么收心、学习怎么开场。把它固定成 3–6 步，下次照着勾就行。</p>
          <button className="btn btn-secondary" type="button" onClick={() => openEditor(undefined, true)}>拿「每日学习」举个例子</button>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing && editing !== 'new' ? '修改 SOP' : '新建 SOP'}>
        <form onSubmit={saveEditor}>
          <div className="form-field"><label htmlFor="sopName">名字</label><input id="sopName" type="text" maxLength={40} placeholder="例：睡前收心" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="sopTrigger">什么时候开始</label><input id="sopTrigger" type="text" maxLength={100} placeholder="时间或场景，例：晚上躺上床前" value={form.trigger} onChange={(e) => setForm({ ...form, trigger: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="sopSteps">按顺序做什么</label><textarea id="sopSteps" rows={6} placeholder={'一行一步，写 3–6 行，例如：\n把手机放到客厅充电\n洗漱、换上睡衣\n在床上读 10 页纸质书'} value={form.steps} onChange={(e) => setForm({ ...form, steps: e.target.value })} /></div>
          <div className="form-field"><label htmlFor="sopDoneWhen">做到什么程度算完</label><input id="sopDoneWhen" type="text" maxLength={200} placeholder="例：关灯躺下时没再看手机" value={form.doneWhen} onChange={(e) => setForm({ ...form, doneWhen: e.target.value })} /></div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setEditing(null)}>取消</button>
            {editing && editing !== 'new' && (
              <button className="text-btn danger" type="button" onClick={() => { const target = editing; setEditing(null); void removeSop(target); }}>删除这张</button>
            )}
            <button className="btn btn-primary" type="submit">保存</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
