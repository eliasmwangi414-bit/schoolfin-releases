import React, { useState } from 'react';
import { setSetting } from '../db';
import { syncSchoolProfile, generateSchoolId } from '../firebaseSync';
import { Building2, MapPin, Phone, Mail, User, ShieldCheck, Cloud } from 'lucide-react';

export default function SetupWizard({ onComplete }) {
  const [formData, setFormData] = useState({
    schoolName: '',
    registrationNumber: '',
    headteacherName: '',
    schoolType: 'Private',
    county: '',
    phone: '',
    email: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!formData.schoolName.trim()) { setError('School Name is required.'); return; }
    setLoading(true);
    try {
      // Generate a unique, permanent schoolId for this school
      const schoolId = generateSchoolId(formData.schoolName);
      const profile = {
        ...formData,
        schoolId,
        setupDate: new Date().toISOString()
      };
      // Save to local DB
      await setSetting('school_profile', profile);
      // Push to Firestore so other devices can join this school
      await syncSchoolProfile(profile);
      onComplete(profile);
    } catch (err) {
      console.error('Failed to save school profile:', err);
      setError('An error occurred while saving the profile. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      background: 'radial-gradient(circle at 50% 50%, #151826 0%, #090a10 100%)',
      padding: '2rem'
    }}>
      <div className="glass-panel" style={{
        width: '100%',
        maxWidth: '600px',
        padding: '3rem 2.5rem',
        background: 'rgba(15, 17, 26, 0.95)',
        border: '1px solid rgba(255, 255, 255, 0.15)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
        color: '#f8fafc'
      }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '16px',
            background: 'var(--color-primary-gradient)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            marginBottom: '1rem',
            boxShadow: '0 8px 20px rgba(99, 102, 241, 0.3)'
          }}>
            <Building2 size={32} />
          </div>
          <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: '0.5rem', color: '#ffffff' }}>Welcome to SchoolFin</h2>
          <p style={{ fontSize: '1rem', color: '#cbd5e1', lineHeight: '1.5' }}>
            Set up your school's profile. Your data will be securely stored and synced to the cloud.
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.75rem', padding: '0.25rem 0.75rem', borderRadius: '999px', background: 'rgba(99,102,241,0.1)', border: '1px solid rgba(99,102,241,0.25)', fontSize: '0.72rem', color: '#818cf8' }}>
            <Cloud size={12} /> A unique School ID will be generated automatically
          </div>
        </div>

        {error && (
          <div style={{
            padding: '0.75rem 1rem',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.2)',
            borderRadius: '8px',
            color: '#f87171',
            fontSize: '0.85rem',
            marginBottom: '1.5rem',
            textAlign: 'center'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><Building2 size={16} /> School Name *</label>
              <input
                type="text"
                name="schoolName"
                value={formData.schoolName}
                onChange={handleChange}
                placeholder="e.g. Greenhills Academy"
                required
                style={{ fontSize: '1rem', padding: '0.8rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><ShieldCheck size={16} /> Registration Number</label>
              <input
                type="text"
                name="registrationNumber"
                value={formData.registrationNumber}
                onChange={handleChange}
                placeholder="Ministry Reg No."
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><User size={16} /> Headteacher Name</label>
              <input
                type="text"
                name="headteacherName"
                value={formData.headteacherName}
                onChange={handleChange}
                placeholder="Full Name"
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><Building2 size={16} /> School Type</label>
              <select 
                name="schoolType" 
                value={formData.schoolType} 
                onChange={handleChange}
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(15,17,26,0.95)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              >
                <option value="Private">Private</option>
                <option value="Public">Public</option>
                <option value="International">International</option>
              </select>
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><MapPin size={16} /> County</label>
              <input
                type="text"
                name="county"
                value={formData.county}
                onChange={handleChange}
                placeholder="e.g. Nairobi"
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><Phone size={16} /> Contact Phone</label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="e.g. 0712345678"
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>

            <div className="form-group">
              <label style={{ color: '#e2e8f0', fontSize: '0.85rem', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}><Mail size={16} /> Email Address</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="school@example.com"
                style={{ fontSize: '0.95rem', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.06)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading}
            style={{
              width: '100%',
              padding: '1rem',
              fontSize: '1.05rem',
              marginTop: '1rem',
              boxShadow: '0 8px 20px rgba(99, 102, 241, 0.3)'
            }}
          >
            {loading ? 'Saving Profile...' : 'Complete Setup & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
