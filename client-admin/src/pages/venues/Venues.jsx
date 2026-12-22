import React, { useState, useEffect, useMemo } from 'react';
import { MapPin, Plus, Crosshair, CheckCircle2, Compass } from 'lucide-react';
import { DashboardHeader } from '../../components/dashboard/DashboardComponents';
import CustomSelect from '../../components/CustomSelect';
import LoadingState from '../../components/LoadingState';
import platformService from '../../services/platformService';
import { useAuth } from '../../context/AuthContext';

const FALLBACK_BUILDINGS = [
  'Computer Science Department (Octagon)',
  'Asogli Block',
  'Afadjato Block',
  'Afese Block',
  'G.M. Afeti Auditorium',
  'Amatrol Engineering Laboratory',
  'F. O. Kwami Block',
  'Nunya Library',
];

const OTHER_BUILDING = '__OTHER__';

const Venues = () => {
  const { user } = useAuth();
  const canManage = user?.role === 'admin';

  const [venues, setVenues] = useState([]);
  const [buildings, setBuildings] = useState(FALLBACK_BUILDINGS);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buildingChoice, setBuildingChoice] = useState(FALLBACK_BUILDINGS[0]);
  const [form, setForm] = useState({
    code: '',
    name: '',
    building: FALLBACK_BUILDINGS[0],
    latitude: '6.59785',
    longitude: '0.46482',
    radius_r: '20',
  });

  const buildingOptions = useMemo(
    () => [
      ...buildings.map((b) => ({ value: b, label: b })),
      { value: OTHER_BUILDING, label: 'Other Campus Facility' },
    ],
    [buildings]
  );

  const load = async () => {
    try {
      setLoading(true);
      const data = await platformService.getVenues();
      setVenues(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    platformService
      .getHandbookMeta()
      .then((meta) => {
        if (meta?.buildings?.length) {
          setBuildings(meta.buildings);
        }
      })
      .catch(() => {});
  }, []);

  const captureCurrentGps = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is not supported on this device.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
        setNotice(`Captured GPS (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}) ± ${Math.round(pos.coords.accuracy)}m.`);
      },
      (err) => setError(`Location error: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      setSaving(true);
      await platformService.createVenue({
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        radius_r: Number(form.radius_r),
      });
      setForm({ code: '', name: '', building: buildings[0] || FALLBACK_BUILDINGS[0], latitude: '6.59785', longitude: '0.46482', radius_r: '20' });
      setBuildingChoice(buildings[0] || FALLBACK_BUILDINGS[0]);
      setShowForm(false);
      setNotice('Pilot lecture venue registered and calibrated.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRecalibrateRadius = async (venue, newRadius) => {
    try {
      await platformService.updateVenue(venue.venue_id, { radius_r: Number(newRadius) });
      setNotice(`Updated boundary radius R for ${venue.code} to ${newRadius} m.`);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ padding: '0 0 24px' }}>
      <DashboardHeader
        title="Lecture Venues"
        subtitle="Configure campus lecture hall coordinates and attendance boundary radii."
      />
      <div style={{ padding: '0 14px' }}>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13 }}>
          {error}
        </div>
      )}
      {notice && (
        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', padding: '12px 16px', borderRadius: 10, marginBottom: 16, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}

      {canManage && (
        <div style={{ marginBottom: 20 }}>
          <button
            onClick={() => setShowForm((v) => !v)}
            style={{
              background: '#000066',
              color: '#fff',
              border: 'none',
              padding: '10px 16px',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Plus size={16} />
            <span>{showForm ? 'Cancel' : 'Register Lecture Venue'}</span>
          </button>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: 20,
            marginBottom: 24,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          <input
            placeholder="Venue Code (e.g. CS-LAB-2)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            required
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
          />
          <input
            placeholder="Venue Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
          />
          <CustomSelect
            value={buildingChoice}
            onChange={(val) => {
              setBuildingChoice(val);
              setForm((prev) => ({ ...prev, building: val === OTHER_BUILDING ? '' : val }));
            }}
            options={buildingOptions}
          />
          {buildingChoice === OTHER_BUILDING && (
            <input
              placeholder="Specify Campus Building / Block"
              value={form.building}
              onChange={(e) => setForm({ ...form, building: e.target.value })}
              required
              style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
            />
          )}
          <input
            type="number"
            step="0.000001"
            placeholder="Latitude"
            value={form.latitude}
            onChange={(e) => setForm({ ...form, latitude: e.target.value })}
            required
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
          />
          <input
            type="number"
            step="0.000001"
            placeholder="Longitude"
            value={form.longitude}
            onChange={(e) => setForm({ ...form, longitude: e.target.value })}
            required
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
          />
          <input
            type="number"
            min="5"
            max="200"
            placeholder="Radius R (metres)"
            value={form.radius_r}
            onChange={(e) => setForm({ ...form, radius_r: e.target.value })}
            required
            style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
          />
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={captureCurrentGps}
              style={{
                background: '#f1f5f9',
                color: '#0f172a',
                border: '1px solid #cbd5e1',
                padding: '9px 14px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Crosshair size={15} />
              <span>Use My Current GPS</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                background: '#2563eb',
                color: '#fff',
                border: 'none',
                padding: '9px 18px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {saving ? 'Saving...' : 'Save Calibrated Venue'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
        {loading ? (
          <LoadingState variant="cards" />
        ) : (
          venues.map((v) => (
            <div key={v.venue_id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ background: '#eef2ff', color: '#000066', padding: '4px 10px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>
                  {v.code}
                </span>
                <span style={{ fontSize: 12, color: '#1d4ed8', fontWeight: 700, background: '#eff6ff', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: 6 }}>
                  R = {v.radius_r} m
                </span>
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>{v.name}</div>
              <div style={{ fontSize: 13, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <MapPin size={14} />
                <span>{v.building}</span>
              </div>
              <div style={{ fontSize: 12, color: '#475569', background: '#f8fafc', padding: '8px 10px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
                <Compass size={14} />
                <span>{Number(v.latitude).toFixed(5)}, {Number(v.longitude).toFixed(5)}</span>
              </div>
              {canManage && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Quick Radius:</span>
                  {[15, 20, 25, 35].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRecalibrateRadius(v, r)}
                      style={{
                        padding: '4px 8px',
                        fontSize: 11,
                        borderRadius: 6,
                        border: Number(v.radius_r) === r ? '1px solid #2563eb' : '1px solid #cbd5e1',
                        background: Number(v.radius_r) === r ? '#eff6ff' : '#fff',
                        color: Number(v.radius_r) === r ? '#1d4ed8' : '#334155',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {r}m
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
      </div>
    </div>
  );
};

export default Venues;
