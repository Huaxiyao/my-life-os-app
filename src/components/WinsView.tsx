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
  const starred = wins.filter((item) => item.star).length;

  async function addWin(event: React.FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    const saved = await add('wins', { id: uid(), text: value, happenedOn: date, createdAt: nowIso(), star: false });
    if (!saved) return;
    setText('');
    setDate(todayStr());
  }

  async function removeWin(item: Win) {
    if (!window.confirm('删除这条成功记录？')) return;
    await remove('wins', item.id);
  }

  return (
    <section className="module-view wins-view" aria-label="成功记录">
      <form className="win-compose" onSubmit={addWin}>
        <label className="sr-only" htmlFor="inputText">做成了什么</label>
        <textarea id="inputText" rows={2} maxLength={500} placeholder="今天做成了哪件小事？只写已经做到的，比如「把卡了三天的报错调通了」" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void addWin(e); }
        }} />
        <div className="win-compose-bar">
          <input aria-label="发生日期" className="date-inline" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn btn-primary" type="submit">记下来</button>
        </div>
      </form>

      {wins.length > 0 && (
        <div className="list-meta-line">
          <span>点星标出这周最想记住的几件</span>
          <span className="quiet-text">标了星 {starred} 条</span>
        </div>
      )}

      <div className="win-list">
        {wins.map((item) => (
          <article className={`win-row${item.star ? ' is-starred' : ''}`} key={item.id}>
            <button className={`star-btn${item.star ? ' on' : ''}`} type="button" aria-label={item.star ? '取消标星' : '标星'} aria-pressed={item.star} onClick={() => void patch('wins', item.id, { star: !item.star })}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill={item.star ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3.6l2.5 5.1 5.6.8-4 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4-4 5.6-.8z" />
              </svg>
            </button>
            <div className="win-body">
              <p className="win-text">{item.text}</p>
              <span className="quiet-text">{fmtShort(item.happenedOn)}</span>
            </div>
            <button className="text-btn danger subtle" type="button" onClick={() => void removeWin(item)}>删除</button>
          </article>
        ))}
      </div>
      {wins.length === 0 && (
        <p className="blank-line">还没有记录。不用等到做出大事——「今天按时起来吃了早饭」就值得写第一句。</p>
      )}
    </section>
  );
}
