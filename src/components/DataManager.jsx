import React, { useEffect, useRef, useState } from 'react';
import { listRows, saveRow } from '../services/api.js';

const PAGE_SIZE = 15;
const displayError = e => e?.code === '23505' ? 'Mã hồ sơ hoặc biển số đã tồn tại.' : (e?.message || 'Thao tác không thành công.');
const defaultValue = f => f.default ?? (f.type === 'checkbox' ? true : '');

export default function DataManager({ title, description, table, fields, columns, canWrite, searchKeys, filterOptions, filterKey, detail, refreshExtra, newDisabled = false }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [formError, setFormError] = useState('');
  const [viewing, setViewing] = useState(null);
  const saving = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(0);

  async function refresh() {
    const run = ++generation.current;
    setLoading(true); setError('');
    try {
      const data = await listRows(table);
      if (refreshExtra) await refreshExtra();
      if (mounted.current && run === generation.current) setRows(data);
    } catch (e) {
      if (mounted.current && run === generation.current) setError(displayError(e));
    } finally { if (mounted.current && run === generation.current) setLoading(false); }
  }
  useEffect(() => {
    mounted.current = true; refresh();
    return () => { mounted.current = false; generation.current++; };
  }, [table]);

  const q = search.trim().toLocaleLowerCase('vi');
  const filtered = rows.filter(r => (status === 'all' || r.active === (status === 'active'))
    && (category === 'all' || r[filterKey] === category)
    && (!q || searchKeys.some(k => String(r[k] ?? '').toLocaleLowerCase('vi').includes(q))));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function open(row) {
    setForm(Object.fromEntries(fields.map(f => [f.key, row ? (row[f.key] ?? '') : defaultValue(f)])));
    setEditing(row ?? {}); setFormError(''); setMessage(''); setViewing(null);
  }
  async function submit(event) {
    event.preventDefault();
    if (!canWrite || saving.current) return;
    setFormError(''); setMessage('');
    const payload = {};
    try {
      for (const f of fields) {
        if ((f.createOnly && editing.id) || (f.editOnly && !editing.id)) continue;
        let v = form[f.key];
        if (typeof v === 'string') v = v.trim();
        if (f.required && (v === '' || v == null)) throw new Error(`Cần nhập ${f.label}.`);
        if (f.type === 'number') {
          if (v === '' || v == null) throw new Error(`Cần nhập ${f.label}.`);
          v = Number(v);
          if (!Number.isFinite(v) || (f.integer && !Number.isInteger(v)) || (f.min != null && v < f.min) || (f.max != null && v > f.max)) throw new Error(`${f.label} không hợp lệ.`);
        }
        if (f.type === 'date' && v === '') v = null;
        payload[f.key] = v;
      }
      saving.current = true; setBusy(true);
      await saveRow(table, payload, editing.id);
      setEditing(null); setMessage('Đã lưu dữ liệu thành công.');
      await refresh();
    } catch (e) { setFormError(displayError(e)); }
    finally { saving.current = false; setBusy(false); }
  }

  async function toggle(row) {
    if (!canWrite || saving.current) return;
    if (!window.confirm(`${row.active ? 'Ngừng hoạt động' : 'Kích hoạt lại'} hồ sơ ${row.name ?? row.plate}? Lịch sử dữ liệu sẽ được giữ lại.`)) return;
    saving.current = true; setBusy(true); setError(''); setMessage('');
    try { await saveRow(table, { active: !row.active }, row.id); setMessage('Đã cập nhật trạng thái.'); await refresh(); }
    catch (e) { setError(displayError(e)); }
    finally { saving.current = false; setBusy(false); }
  }

  return <section className="panel dt-manager">
    <div className="dt-toolbar"><div><h2>{title}</h2><p>{description}</p></div>
      <div className="dt-actions"><button className="dt-btn secondary" disabled={loading || busy} onClick={refresh}>Làm mới</button>
      {canWrite && <button className="dt-btn" disabled={loading || busy || newDisabled || Boolean(error)} onClick={() => open(null)}>+ Thêm mới</button>}</div>
    </div>
    {!canWrite && <p className="dt-hint">Tài khoản KTV chỉ có quyền xem module này.</p>}
    {newDisabled && canWrite && <p className="dt-hint">Cần có ít nhất một chương trình đào tạo đang hoạt động trước khi thêm học viên.</p>}
    {error && <div className="dt-error" role="alert">{error}</div>}
    {message && <div className="dt-success" role="status">{message}</div>}
    <div className="dt-filters">
      <input aria-label="Tìm kiếm" placeholder="Tìm kiếm hồ sơ..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
      <select aria-label="Trạng thái" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">Mọi trạng thái</option><option value="active">Đang hoạt động</option><option value="inactive">Ngừng hoạt động</option></select>
      {filterOptions && <select aria-label="Loại hồ sơ" value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}><option value="all">Tất cả loại</option>{filterOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
    </div>
    {loading ? <p>Đang tải dữ liệu...</p> : <><div className="table-wrapper"><table><thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}<th>Trạng thái</th><th>Thao tác</th></tr></thead>
      <tbody>{shown.map(row => <tr key={row.id}>{columns.map(c => <td key={c.key}>{c.render ? c.render(row) : (row[c.key] || '—')}</td>)}<td><span className={`dt-pill ${row.active ? 'on' : ''}`}>{row.active ? 'Hoạt động' : 'Ngừng'}</span></td><td><div className="dt-actions">
        {detail && <button className="dt-btn secondary" disabled={busy} onClick={() => { setViewing(row); setEditing(null); }}>Chi tiết</button>}
        {canWrite && <><button className="dt-btn secondary" disabled={busy} onClick={() => open(row)}>Sửa</button><button className="dt-btn secondary" disabled={busy} onClick={() => toggle(row)}>{row.active ? 'Ngừng' : 'Kích hoạt'}</button></>}
        {!detail && !canWrite && '—'}</div></td></tr>)}</tbody></table></div>
      {!shown.length && <p>Không có hồ sơ phù hợp.</p>}
      <div className="dt-toolbar dt-pagination"><small>{filtered.length} hồ sơ · Trang {currentPage}/{pages}</small><div className="dt-actions"><button className="dt-btn secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button><button className="dt-btn secondary" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Sau</button></div></div></>}
    {editing && <section className="dt-editor"><div className="dt-toolbar"><h3>{editing.id ? 'Cập nhật hồ sơ' : 'Thêm hồ sơ mới'}</h3><button disabled={busy} className="dt-btn secondary" onClick={() => setEditing(null)}>Đóng</button></div>
      <form onSubmit={submit}><div className="dt-form-grid">{fields.filter(f => !(f.editOnly && !editing.id)).map(f => {
        const disabled = busy || Boolean(f.createOnly && editing.id);
        const common = { disabled, required: f.required, value: form[f.key] ?? '', onChange: e => setForm(old => ({ ...old, [f.key]: e.target.value })) };
        return <label className={`dt-field ${f.type === 'textarea' ? 'wide' : ''}`} key={f.key}><span>{f.label}{f.required ? ' *' : ''}</span>
          {f.type === 'select' ? <select {...common}><option value="">Chọn...</option>{f.options.map(o => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}</select> : f.type === 'textarea' ? <textarea {...common} rows={3} /> : f.type === 'checkbox' ? <input type="checkbox" disabled={disabled} checked={Boolean(form[f.key])} onChange={e => setForm(old => ({ ...old, [f.key]: e.target.checked }))} /> : <input {...common} type={f.type || 'text'} min={f.min} max={f.max} step={f.integer ? 1 : f.step} />}
          {f.help && <small>{f.help}</small>}
        </label>;
      })}</div>{formError && <div role="alert" className="dt-error">{formError}</div>}<div className="dt-actions"><button className="dt-btn" type="submit" disabled={busy}>{busy ? 'Đang lưu...' : 'Lưu hồ sơ'}</button><button type="button" className="dt-btn secondary" disabled={busy} onClick={() => setEditing(null)}>Hủy</button></div></form>
    </section>}
    {viewing && detail && <section className="dt-editor"><div className="dt-toolbar"><h3>Chi tiết hồ sơ</h3><button className="dt-btn secondary" onClick={() => setViewing(null)}>Đóng</button></div>{detail(rows.find(r => r.id === viewing.id) || viewing)}</section>}
  </section>;
}
