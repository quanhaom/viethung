import React, { useState } from 'react';
import DataManager from '../components/DataManager.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import { listRows, todayVN, fmt, transmissionLabel } from '../services/api.js';
import { licenseOptions } from './Programs.jsx';

const amount = (key, label, integer = true) => ({ key, label, type: 'number', integer, min: 0, step: integer ? 1 : '0.01', default: 0, required: true, editOnly: true });
export default function Students() {
  const [programs, setPrograms] = useState([]);
  const [progress, setProgress] = useState([]);
  async function refreshExtra() {
    const [p, d] = await Promise.all([listRows('programs'), listRows('student_progress', 'student_id')]);
    setPrograms(p); setProgress(d);
  }
  const progressById = new Map(progress.map(p => [p.student_id, p]));
  const fields = [
    { key: 'code', label: 'Mã học viên (mã DAT)', required: true }, { key: 'name', label: 'Họ và tên', required: true },
    { key: 'email', label: 'Email nhận thông báo', type: 'email' }, { key: 'phone', label: 'Số điện thoại', type: 'tel' }, { key: 'birth_date', label: 'Ngày sinh', type: 'date' },
    { key: 'address', label: 'Địa chỉ' }, { key: 'course', label: 'Khóa / lớp' },
    { key: 'enrolled_on', label: 'Ngày ghi danh', type: 'date', default: todayVN(), required: true },
    { key: 'program_id', label: 'Chương trình đào tạo', type: 'select', required: true, createOnly: true, options: programs.map(p => ({ value: p.id, disabled: !p.active, label: `${p.code} – ${p.name} (${transmissionLabel(p.transmission)})${p.active ? '' : ' [ngừng]'}` })), help: 'Chỉ chọn chương trình đang áp dụng. Chỉ tiêu được chốt khi ghi danh.' },
    { key: 'priority', label: 'Mức ưu tiên (0–3)', type: 'number', default: 0, integer: true, min: 0, max: 3, required: true },
    amount('yard_km_done', 'Km sân tập đã hoàn thành', false), amount('yard_minutes_done', 'Phút sân tập đã học'), amount('cabin_minutes_done', 'Phút cabin đã học'), amount('theory_minutes_done', 'Phút lý thuyết đã học'),
    { key: 'notes', label: 'Ghi chú', type: 'textarea' }, { key: 'active', label: 'Đang theo học', type: 'checkbox' }
  ];
  const columns = [
    { key: 'code', label: 'Mã HV' }, { key: 'name', label: 'Họ tên' }, { key: 'phone', label: 'Điện thoại' }, { key: 'email', label: 'Email' }, { key: 'course', label: 'Khóa' },
    { key: 'license_class', label: 'Hạng' }, { key: 'transmission', label: 'Hộp số', render: r => transmissionLabel(r.transmission) },
    { key: 'dat', label: 'DAT đã ghi nhận', render: r => progressById.has(r.id) ? `${fmt(progressById.get(r.id).dat_km)} / ${fmt(r.target_km)} km` : "—" },
    { key: 'met', label: 'Tiến độ', render: r => <span className={`dt-pill ${progressById.get(r.id)?.tracked_targets_met ? 'on' : ''}`}>{progressById.get(r.id)?.tracked_targets_met ? 'Đủ chỉ tiêu theo dõi' : 'Chưa đủ'}</span> }
  ];
  function detail(r) {
    const d = progressById.get(r.id);
    return <><p><strong>{r.code} · {r.name}</strong> — {r.license_class}, {transmissionLabel(r.transmission)}, phiên bản {r.program_version}</p>
      <div className="dt-detail-grid"><p>Ngày sinh: {r.birth_date || '—'}</p><p>Điện thoại: {r.phone || '—'}</p><p>Địa chỉ: {r.address || '—'}</p><p>Ghi danh: {r.enrolled_on}</p><p>Ghi chú: {r.notes || '—'}</p></div>
      {!d ? <p>Không có dữ liệu tiến độ. Hãy làm mới.</p> : <div className="dt-detail-grid">
        <ProgressBar label="Quãng đường DAT" done={d.dat_km} target={r.target_km} unit="km" />
        <ProgressBar label="Thời gian DAT" done={d.dat_minutes / 60} target={r.target_minutes / 60} unit="giờ" />
        <ProgressBar label="Quãng đường sân tập" done={r.yard_km_done} target={r.target_yard_km} unit="km" />
        <ProgressBar label="Thời gian sân tập" done={r.yard_minutes_done / 60} target={r.target_yard_minutes / 60} unit="giờ" />
        <ProgressBar label="Cabin" done={r.cabin_minutes_done / 60} target={r.target_cabin_minutes / 60} unit="giờ" />
        <ProgressBar label="Lý thuyết" done={r.theory_minutes_done / 60} target={r.target_theory_minutes / 60} unit="giờ" />
      </div>}
      <p className="dt-hint">DAT lấy tổng tích lũy mới nhất đã ghi nhận từ máy; nếu chưa có ảnh tích lũy thì dùng dữ liệu cũ. Đủ chỉ tiêu theo dõi không đồng nghĩa đủ điều kiện sát hạch.</p></>;
  }
  return <DataManager title="Quản lý học viên" description="Hồ sơ, chương trình B1/B2 và lộ trình học. Thời lượng nhập bằng phút." table="students" fields={fields} columns={columns} canWrite={true} searchKeys={['code','name','phone','course','license_class']} filterKey="license_class" filterOptions={licenseOptions} detail={detail} refreshExtra={refreshExtra} newDisabled={!programs.some(p => p.active)} />;
}
