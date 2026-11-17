import { useEffect, useRef, useState } from 'react';
import { Modal } from './Common';
import { classifyFinance, formatMoney, nowIso, todayStr, uid } from '../utils';
import type { Collection, Finance } from '../types';

interface Props {
  add: <T,>(collection: Collection, item: unknown) => Promise<T | null>;
  notify: (message: string) => void;
}

// 手机上从底部滑出的快捷记账：金额 + 一句话，口袋按描述自动判断（与财务页同一套规则）
export default function QuickSpend({ add, notify }: Props) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [desc, setDesc] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  // 等抽屉动画走完再聚焦，避免键盘和过渡抢位置
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => amountRef.current?.focus(), 260);
    return () => window.clearTimeout(id);
  }, [open]);

  const pocket = classifyFinance(desc.trim() || '今日吃饭');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return notify('金额需要大于 0');
    const saved = await add<Finance>('finance', {
      id: uid(),
      date: todayStr(),
      amount: value,
      pocket,
      covers: 1,
      auto: true,
      description: desc.trim() || '今日吃饭',
      createdAt: nowIso(),
    });
    if (!saved) return;
    setAmount('');
    setDesc('');
    setOpen(false);
    notify(`记下了：${formatMoney(value)} · ${pocket}`);
  }

  return (
    <>
      <button className="quick-spend-fab" type="button" onClick={() => setOpen(true)}>
        <span aria-hidden="true">＋</span> 记一笔
      </button>
      <Modal open={open} onClose={() => setOpen(false)} kicker="QUICK SPEND / 随手记" title="记一笔" className="spend-sheet">
        <form onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="sheetAmount">花了多少</label>
            <input
              ref={amountRef}
              id="sheetAmount"
              className="sheet-amount"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              placeholder="例：20"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="sheetDesc">花在哪（可留空）</label>
            <input
              id="sheetDesc"
              type="text"
              maxLength={60}
              autoComplete="off"
              placeholder="例：午饭食堂 / 奶茶 / 话费"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
            />
          </div>
          <p className="sheet-target">
            将记到 <strong>{pocket}</strong> 口袋 · 今天 · 摊 1 周
          </p>
          <div className="dialog-actions">
            <button className="btn btn-ghost" type="button" onClick={() => setOpen(false)}>取消</button>
            <button className="btn btn-primary" type="submit">记下</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
