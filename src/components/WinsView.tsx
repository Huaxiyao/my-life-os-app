import { useState } from 'react';
import { fmtShort, nowIso, todayStr, uid } from '../utils';
import type { Win } from '../types';

interface Props {
  wins: Win[];
  notify: (message: string) => void;
  add: <T,>(collection: 'wins', item: unknown) => Promise<T | null>;
  patch: <T,>(collection: 'wins', id: string, changes: unknown) => Promise<T | null>;
  remove: (collection: 'wins', id: string) => Promise<boolean>;
}

export default function WinsView({ wins, notify, add, patch, remove }: Props) {
  const [text, setText] = useState('');
  const [date, setDate] = useState(todayStr());
  const starCount = wins.filter((item) => item.star).length;

  async function addWin(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return notify('先写一句已经做成的事');
    const saved = await add('wins', { id: uid(), text: value, happenedOn: date, createdAt: nowIso(), star: false });
    if (!saved) return;
    setText('');
    setDate(todayStr());
    notify('记下了，这件小事算数');
  }

  async function removeWin(item: Win) {
    if (!window.confirm('删除这条成功记录？')) return;
    if (!await remove('wins', item.id)) return;
    notify('已删除这条记录');
  }

  return (
    <section className="module-view" aria-label="成功记录">
      <form className="composer paper-panel" onSubmit={addWin}>
        <label className="field-label" htmlFor="inputText">今天做成了什么？</label>
        <textarea id="inputText" rows={3} maxLength={500} placeholder="写一句具体事实。例：今天独立调通了 flex 居中" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void addWin(e); }
        }} />
        <div className="composer-row">
          <label className="date-label" htmlFor="inputDate">发生日期
            <input id="inputDate" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button className="btn btn-primary" type="submit">记下来</button>
        </div>
        <p className="composer-hint">小事也算。只写“已做到”，不写“应该做到”。Enter 提交，Shift + Enter 换行。</p>
      </form>

      <div className="module-toolbar wins-toolbar">
        <p className="stats-line">{wins.length ? `${String(wins.length).padStart(2, '0')} 条记录 / 标 ★ ${starCount} 条` : '00 条记录 / 第一条小事也算'}</p>
        <p className="toolbar-note">每周挑 3 条最打动自己的标 ★</p>
      </div>

      <div className="win-list">
        {wins.map((item) => (
          <article className={`win-item${item.star ? ' starred' : ''}`} key={item.id}>
            <button className={`star-btn${item.star ? ' on' : ''}`} type="button" aria-label={item.star ? '取消标星' : '标星'} onClick={() => void patch('wins', item.id, { star: !item.star })}>{item.star ? '★' : '☆'}</button>
            <div className="win-body">
              <p className="win-text">{item.text}</p>
              <p className="win-meta">发生 {fmtShort(item.happenedOn)} / 记于 {fmtShort(item.createdAt)}</p>
            </div>
            <button className="text-btn danger" type="button" onClick={() => void removeWin(item)}>删除</button>
          </article>
        ))}
      </div>
      {wins.length === 0 && (
        <div className="empty-state compact">
          <span className="empty-index" aria-hidden="true">00</span>
          <div>
            <p className="eyebrow">SMALL WINS COUNT</p>
            <h2>第一条，不用等到很厉害才写</h2>
            <p>「坚持学习第 10 天」可以，「今天独立解决一个报错」也可以。</p>
          </div>
        </div>
      )}
    </section>
  );
}
