import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../store/slices/authSlice';
import { ArrowLeft, Phone, Mail, MapPin, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// DLP Fee Structure Component
const DLPFeeStructure = ({ navigate }) => {
  const shareToWhatsApp = () => {
    const message = `IHEZA - DENIZ LOWER PRIMARY
SCHOOL FEES STRUCTURE 2026

1. NEW ADMISSION
- Admission Fees: 150,000/-
- Caution Fees: 20,000/-
- Application Form: 10,000/-
Total Entry Fees: 180,000/-

Note: Entrance fees for learners from LALE BUSTANI is 100,000/-
Old students pay ONLY caution fees

OTHER FEES:
- English Story Books: 50,000/-
- Events and Trips: 70,000/-
- Fine Art and Craft: FREE

2. SCHOOL FEES
Monthly: 160,000/-
First Installment: 875,000/-
Second Installment: 875,000/-
TOTAL ANNUAL: 2,050,000/-

3. UNIFORM: 100,000/-
- School T-Shirt: 25,000/-
- Trousers/Skirt: 35,000/-
- Sports T-Shirt: 15,000/-
- Sports Trousers: 25,000/-

4. DISCOUNTS
- 3rd Child: 50,000/-
- 4th Child: 75,000/-
- 5th Child: 80,000/-

5. PAYMENT DETAILS
Bank: EXIM BANK
Account: IHEZA - DENIZ LOWER PRIMARY
Number: 0150028734

Contact: 0748 555525 / 0776101088`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div className="fee-structure-page">
      <style>{`
        .fee-structure-page {
          padding: 1.5rem;
          max-width: 1200px;
          margin: 0 auto;
          min-height: 100vh;
        }
        .fee-header {
          background: linear-gradient(135deg, #0f4c81 0%, #1a5f9e 100%);
          color: white;
          padding: 2rem;
          border-radius: 1rem;
          text-align: center;
          margin-bottom: 2rem;
          box-shadow: 0 4px 20px rgba(15, 76, 129, 0.3);
        }
        .fee-header h1 {
          font-size: 1.75rem;
          font-weight: 700;
          margin: 0 0 0.5rem;
          color: #ffffff;
        }
        .fee-subtitle {
          font-size: 1.125rem;
          opacity: 0.9;
          margin: 0 0 1rem;
          color: #ffffff;
        }
        .header-actions {
          display: flex;
          gap: 1rem;
          justify-content: center;
          margin-top: 1.5rem;
        }
        .header-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.75rem 1.25rem;
          border-radius: 0.5rem;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          border: none;
        }
        .btn-back {
          background: rgba(255,255,255,0.2);
          color: white;
        }
        .btn-back:hover {
          background: rgba(255,255,255,0.3);
        }
        .btn-whatsapp {
          background: #25d366;
          color: white;
        }
        .btn-whatsapp:hover {
          background: #128c7e;
        }
        .section-card {
          background: white;
          border-radius: 1rem;
          overflow: hidden;
          box-shadow: 0 2px 12px rgba(0,0,0,0.1);
          margin-bottom: 1.5rem;
        }
        .section-header {
          padding: 1rem 1.5rem;
          color: white;
          font-weight: 700;
          font-size: 1.1rem;
        }
        .section-header.green { background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%); }
        .section-header.blue { background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); }
        .section-header.purple { background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%); }
        .section-header.orange { background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); }
        .section-header.teal { background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); }
        .section-content {
          padding: 1rem 1.5rem;
        }
        .fee-table {
          width: 100%;
          border-collapse: collapse;
        }
        .fee-table th, .fee-table td {
          padding: 0.75rem;
          text-align: left;
          border-bottom: 1px solid #e2e8f0;
        }
        .fee-table th {
          background: #f8fafc;
          font-weight: 600;
          color: #475569;
          font-size: 0.85rem;
        }
        .fee-table td {
          color: #1e293b;
        }
        .fee-table .amount {
          font-weight: 600;
          color: #0f4c81;
          text-align: right;
        }
        .fee-table .total-row {
          background: #f0f9ff;
          font-weight: 700;
        }
        .fee-table .total-row td {
          color: #0f4c81;
        }
        .fee-table .free {
          color: #22c55e;
          font-weight: 600;
        }
        .note-box {
          background: #fef3c7;
          border-left: 4px solid #f59e0b;
          padding: 1rem;
          margin: 1rem 0;
          border-radius: 0 0.5rem 0.5rem 0;
          font-size: 0.9rem;
          color: #92400e;
        }
        .school-fees-breakdown {
          overflow-x: auto;
        }
        .breakdown-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 600px;
        }
        .breakdown-table th, .breakdown-table td {
          padding: 0.75rem;
          text-align: center;
          border: 1px solid #e2e8f0;
        }
        .breakdown-table th {
          background: #0f4c81;
          color: white;
          font-weight: 600;
          font-size: 0.85rem;
        }
        .breakdown-table td {
          color: #1e293b;
        }
        .breakdown-table td:first-child {
          text-align: left;
          font-weight: 500;
        }
        .breakdown-table .total-row {
          background: #f0f9ff;
          font-weight: 700;
        }
        .breakdown-table .grand-total {
          background: #0f4c81;
          color: white;
          font-weight: 700;
        }
        .info-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 1.5rem;
          margin-bottom: 1.5rem;
        }
        .bank-card {
          background: linear-gradient(135deg, #1e3a5f 0%, #0f4c81 100%);
          color: white;
          border-radius: 1rem;
          padding: 1.5rem;
        }
        .bank-card h3 {
          margin: 0 0 1rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .bank-item {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem 0;
          border-bottom: 1px solid rgba(255,255,255,0.2);
        }
        .bank-item:last-child {
          border-bottom: none;
        }
        .bank-label {
          opacity: 0.8;
        }
        .bank-value {
          font-weight: 600;
        }
        @media (max-width: 768px) {
          .fee-structure-page { padding: 1rem; }
          .fee-header h1 { font-size: 1.25rem; }
          .header-actions { flex-direction: column; }
          .breakdown-table { font-size: 0.8rem; }
        }
      `}</style>

      <div className="fee-header">
        <h1>IHEZA - DENIZ LOWER PRIMARY</h1>
        <p className="fee-subtitle">SCHOOL FEES STRUCTURE 2026</p>
        <div className="header-actions">
          <button className="header-btn btn-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} /> Back
          </button>
          <button className="header-btn btn-whatsapp" onClick={shareToWhatsApp}>
            Share to WhatsApp
          </button>
        </div>
      </div>

      {/* 1. NEW ADMISSION */}
      <div className="section-card">
        <div className="section-header green">1. NEW ADMISSION</div>
        <div className="section-content">
          <h4 style={{ margin: '0 0 1rem', color: '#475569' }}>ENTRY FEES</h4>
          <table className="fee-table">
            <thead>
              <tr>
                <th>PARTICULAR</th>
                <th style={{ textAlign: 'right' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Admission Fees</td>
                <td className="amount">150,000/-</td>
              </tr>
              <tr>
                <td>Caution Fees</td>
                <td className="amount">20,000/-</td>
              </tr>
              <tr>
                <td>Application Form</td>
                <td className="amount">10,000/-</td>
              </tr>
              <tr className="total-row">
                <td>TOTAL</td>
                <td className="amount">180,000/-</td>
              </tr>
            </tbody>
          </table>

          <div className="note-box">
            <strong>NOTE:</strong> Entrance fees for learners coming from LALE BUSTANI is <strong>100,000/-</strong>. Old students will ONLY pay caution fees.
          </div>

          <h4 style={{ margin: '1.5rem 0 1rem', color: '#475569' }}>OTHER FEES</h4>
          <table className="fee-table">
            <thead>
              <tr>
                <th>PARTICULAR</th>
                <th style={{ textAlign: 'right' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>English Story Books</td>
                <td className="amount">50,000/-</td>
              </tr>
              <tr>
                <td>Events and Trips</td>
                <td className="amount">70,000/-</td>
              </tr>
              <tr>
                <td>Fine Art and Craft</td>
                <td className="amount free">FREE</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. SCHOOL FEES BREAKDOWN */}
      <div className="section-card">
        <div className="section-header blue">2. SCHOOL FEES BREAKDOWN</div>
        <div className="section-content school-fees-breakdown">
          <table className="breakdown-table">
            <thead>
              <tr>
                <th>PARTICULAR</th>
                <th>MONTHLY</th>
                <th>FIRST INSTALLMENT</th>
                <th>SECOND INSTALLMENT</th>
                <th>TOTAL ANNUAL</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Tuition Fees</td>
                <td>75,000/-</td>
                <td>450,000/-</td>
                <td>450,000/-</td>
                <td>900,000/-</td>
              </tr>
              <tr>
                <td>Meals</td>
                <td>85,000/-</td>
                <td>425,000/-</td>
                <td>425,000/-</td>
                <td>850,000/-</td>
              </tr>
              <tr>
                <td>Madrassa</td>
                <td className="free">FREE</td>
                <td className="free">FREE</td>
                <td className="free">FREE</td>
                <td className="free">FREE</td>
              </tr>
              <tr className="total-row">
                <td>Subtotal</td>
                <td>160,000/-</td>
                <td>875,000/-</td>
                <td>875,000/-</td>
                <td>-</td>
              </tr>
              <tr>
                <td>New Admission</td>
                <td>-</td>
                <td>180,000/-</td>
                <td>-</td>
                <td>-</td>
              </tr>
              <tr>
                <td>Other (Books, Events)</td>
                <td>-</td>
                <td>120,000/-</td>
                <td>-</td>
                <td>-</td>
              </tr>
              <tr className="grand-total">
                <td>TOTAL</td>
                <td>-</td>
                <td>1,175,000/-</td>
                <td>875,000/-</td>
                <td>2,050,000/-</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. UNIFORM */}
      <div className="section-card">
        <div className="section-header purple">3. UNIFORM</div>
        <div className="section-content">
          <table className="fee-table">
            <thead>
              <tr>
                <th>PARTICULAR</th>
                <th style={{ textAlign: 'right' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>School T-Shirt</td>
                <td className="amount">25,000/-</td>
              </tr>
              <tr>
                <td>Trousers/Skirt</td>
                <td className="amount">35,000/-</td>
              </tr>
              <tr>
                <td>Sports T-Shirt</td>
                <td className="amount">15,000/-</td>
              </tr>
              <tr>
                <td>Sports Trousers</td>
                <td className="amount">25,000/-</td>
              </tr>
              <tr className="total-row">
                <td>TOTAL</td>
                <td className="amount">100,000/-</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. DISCOUNT */}
      <div className="section-card">
        <div className="section-header orange">4. DISCOUNT</div>
        <div className="section-content">
          <table className="fee-table">
            <thead>
              <tr>
                <th>PARTICULAR</th>
                <th style={{ textAlign: 'right' }}>AMOUNT</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>3rd Child</td>
                <td className="amount" style={{ color: '#22c55e' }}>- 50,000/-</td>
              </tr>
              <tr>
                <td>4th Child</td>
                <td className="amount" style={{ color: '#22c55e' }}>- 75,000/-</td>
              </tr>
              <tr>
                <td>5th Child</td>
                <td className="amount" style={{ color: '#22c55e' }}>- 80,000/-</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. PAYMENT DETAILS */}
      <div className="section-card">
        <div className="section-header teal">5. PAYMENT DETAILS</div>
        <div className="section-content">
          <div className="bank-card">
            <h3><CreditCard size={20} /> EXIM BANK</h3>
            <div className="bank-item">
              <span className="bank-label">Bank Name</span>
              <span className="bank-value">EXIM BANK</span>
            </div>
            <div className="bank-item">
              <span className="bank-label">Account Name</span>
              <span className="bank-value">IHEZA - DENIZ LOWER PRIMARY</span>
            </div>
            <div className="bank-item">
              <span className="bank-label">Account Number</span>
              <span className="bank-value">0150028734</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// DUP Fee Structure Component (Original)
const DUPFeeStructure = ({ navigate }) => {
  const feeStructure = [
    { id: 'full-day-header', name: 'FULL DAY', amount: 0, type: 'header', description: 'Full Day Program' },
    { id: 'admission', name: 'Admission Form', amount: 160000, type: 'new-student', description: 'New student only' },
    { id: 'tuition-full', name: 'Tuition Fee', amount: 960000, type: 'tuition', description: 'Full year tuition' },
    { id: 'meal-full', name: 'Meal', amount: 850000, type: 'meal', description: 'Full year meals' },
    { id: 'madrasa', name: 'Madrasa', amount: 0, type: 'free', description: 'All students - Free' },
    { id: 'story-books', name: 'Story Books', amount: 80000, type: 'books', description: 'All students' },
    { id: 'event-trips', name: 'Event and Trips', amount: 70000, type: 'events', description: 'All students' },
    { id: 'origami', name: 'Origami Program', amount: 0, type: 'free', description: 'Grade 5 - Free' },
    { id: 'vocational', name: 'Vocational Training', amount: 0, type: 'free', description: 'Grade 7 - Free' },
    { id: 'tech-ai', name: 'Tech & AI', amount: 0, type: 'free', description: 'Grade 6 & 7 - Free' },
    { id: 'caution', name: 'Caution Fee', amount: 15000, type: 'caution', description: 'All students' },
    { id: 'exams', name: 'Exams', amount: 35000, type: 'exams', description: 'Grade 4 & 7 - CASH' },
    { id: 'remedial', name: 'Remedial Fee', amount: 50000, type: 'remedial', description: 'Grade 4 & 7 - CASH' },
    { id: 'half-day-header', name: 'HALF DAY', amount: 0, type: 'header', description: 'Half Day Program' },
    { id: 'tuition-half', name: 'Tuition Fee', amount: 960000, type: 'tuition', description: 'Full year tuition' },
    { id: 'meal-half', name: 'Meal', amount: 450000, type: 'meal', description: 'Half day meals' },
    { id: 'story-books-half', name: 'Story Books', amount: 80000, type: 'books', description: 'All students' },
    { id: 'event-trips-half', name: 'Event and Trips', amount: 70000, type: 'events', description: 'All students' },
    { id: 'caution-half', name: 'Caution Fee', amount: 15000, type: 'caution', description: 'All students' },
  ];

  const shareToWhatsApp = () => {
    const message = `Deniz Primary School Fee Structure 2025
    
FULL DAY PROGRAM:
- New Student Total: TZS 2,135,000
- Continuing Student: TZS 1,975,000
- First Installment: TZS 987,500
- Second Installment: TZS 987,500

HALF DAY PROGRAM:
- Continuing Student: TZS 1,575,000
- First Installment: TZS 787,500
- Second Installment: TZS 787,500

UNIFORM: TZS 100,000
- T-shirt: TZS 25,000
- Trouser/Skirt: TZS 40,000
- Sport Wear: TZS 35,000

Bank: EXIM BANK
Account: DENIZ UPPER PRIMARY
Number: 0150028733-TZS

Contact: +255757102325
Email: denizprimary@gmail.com`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div className="fee-structure-page">
      <style>{`
        .fee-structure-page {
          padding: 1.5rem;
          max-width: 1200px;
          margin: 0 auto;
          min-height: 100vh;
        }
        .fee-header {
          background: linear-gradient(135deg, #0f4c81 0%, #1a5f9e 100%);
          color: white;
          padding: 2rem;
          border-radius: 1rem;
          text-align: center;
          margin-bottom: 2rem;
          box-shadow: 0 4px 20px rgba(15, 76, 129, 0.3);
        }
        .fee-header h1 {
          font-size: 1.75rem;
          font-weight: 700;
          margin: 0 0 0.5rem;
          color: #ffffff;
        }
        .fee-subtitle {
          font-size: 1.125rem;
          opacity: 0.9;
          margin: 0 0 1rem;
          color: #ffffff;
        }
        .school-info {
          font-size: 0.875rem;
          opacity: 0.8;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 1rem;
          color: #ffffff;
        }
        .header-actions {
          display: flex;
          gap: 1rem;
          justify-content: center;
          margin-top: 1.5rem;
        }
        .header-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.75rem 1.25rem;
          border-radius: 0.5rem;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          border: none;
        }
        .btn-back {
          background: rgba(255,255,255,0.2);
          color: white;
        }
        .btn-back:hover {
          background: rgba(255,255,255,0.3);
        }
        .btn-whatsapp {
          background: #25d366;
          color: white;
        }
        .btn-whatsapp:hover {
          background: #128c7e;
        }
        .programs-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
          gap: 1.5rem;
          margin-bottom: 2rem;
        }
        .program-section {
          background: white;
          border-radius: 1rem;
          overflow: hidden;
          box-shadow: 0 2px 12px rgba(0,0,0,0.1);
        }
        .program-header {
          padding: 1.25rem;
          color: white;
        }
        .program-section.full-day .program-header {
          background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
        }
        .program-section.half-day .program-header {
          background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);
        }
        .program-header h2 {
          font-size: 1.25rem;
          margin: 0 0 0.5rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .program-total {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 0.875rem;
        }
        .total-amount {
          font-size: 1.25rem;
          font-weight: 700;
        }
        .fee-grid {
          padding: 1rem;
        }
        .fee-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.75rem;
          border-bottom: 1px solid #f1f5f9;
        }
        .fee-item:last-child {
          border-bottom: none;
        }
        .fee-item.free {
          background: #f0fdf4;
        }
        .fee-name {
          font-weight: 500;
          color: #1e293b;
        }
        .fee-description {
          font-size: 0.75rem;
          color: #64748b;
        }
        .fee-amount {
          font-weight: 600;
          color: #0f4c81;
        }
        .fee-item.free .fee-amount {
          color: #22c55e;
        }
        .installment-section {
          background: #f8fafc;
          padding: 1rem;
          border-top: 1px solid #e2e8f0;
        }
        .installment-section h3 {
          font-size: 0.875rem;
          font-weight: 600;
          color: #64748b;
          margin: 0 0 0.75rem;
        }
        .installment-grid {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .installment-item {
          background: white;
          padding: 0.75rem;
          border-radius: 0.5rem;
          border: 1px solid #e2e8f0;
        }
        .installment-type {
          font-size: 0.75rem;
          color: #64748b;
          text-transform: uppercase;
        }
        .installment-amount {
          font-size: 1.125rem;
          font-weight: 700;
          color: #1e293b;
        }
        .installment-breakdown {
          font-size: 0.75rem;
          color: #64748b;
          margin-top: 0.25rem;
        }
        .additional-info-section {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
          gap: 1.5rem;
          margin-bottom: 2rem;
        }
        .info-card {
          background: white;
          border-radius: 1rem;
          padding: 1.25rem;
          box-shadow: 0 2px 12px rgba(0,0,0,0.1);
        }
        .info-card h3 {
          font-size: 1rem;
          font-weight: 600;
          color: #1e293b;
          margin: 0 0 1rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .uniform-grid, .discount-grid {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .uniform-item, .discount-item {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem;
          background: #f8fafc;
          border-radius: 0.25rem;
        }
        .uniform-name, .discount-type {
          color: #475569;
        }
        .uniform-price {
          font-weight: 600;
          color: #0f4c81;
        }
        .discount-amount {
          font-weight: 600;
          color: #22c55e;
        }
        .bank-details {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }
        .bank-item {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem;
          background: #f8fafc;
          border-radius: 0.25rem;
        }
        .bank-label {
          color: #64748b;
          font-size: 0.875rem;
        }
        .bank-value {
          font-weight: 600;
          color: #1e293b;
        }
        .payment-instructions {
          background: white;
          border-radius: 1rem;
          padding: 1.25rem;
          box-shadow: 0 2px 12px rgba(0,0,0,0.1);
        }
        .payment-instructions h3 {
          font-size: 1rem;
          font-weight: 600;
          color: #1e293b;
          margin: 0 0 1rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .instructions-content {
          font-size: 0.875rem;
          color: #475569;
          line-height: 1.6;
        }
        .instructions-content p {
          margin: 0 0 0.75rem;
        }
        @media (max-width: 768px) {
          .fee-structure-page {
            padding: 1rem;
          }
          .fee-header h1 {
            font-size: 1.5rem;
          }
          .programs-grid {
            grid-template-columns: 1fr;
          }
          .header-actions {
            flex-direction: column;
          }
        }
      `}</style>

      <div className="fee-header">
        <h1>Deniz Primary School - Fee Structure 2025</h1>
        <p className="fee-subtitle">Grade 4, 5, 6 and 7 Only</p>
        <div className="school-info">
          <span><Mail size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> denizprimary@gmail.com</span>
          <span><MapPin size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> P.O.BOX: 2254, MPENDAE - ZANZIBAR</span>
          <span><Phone size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> +255757102325 / +255678436080</span>
        </div>
        <div className="header-actions">
          <button className="header-btn btn-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} /> Back
          </button>
          <button className="header-btn btn-whatsapp" onClick={shareToWhatsApp}>
            Share to WhatsApp
          </button>
        </div>
      </div>

      <div className="programs-grid">
        {/* FULL DAY PROGRAM */}
        <div className="program-section full-day">
          <div className="program-header">
            <h2>FULL DAY PROGRAM</h2>
            <div className="program-total">
              <span className="total-label">Total Fee for New Student (Full Year):</span>
              <span className="total-amount">2,135,000/=</span>
            </div>
          </div>
          
          <div className="fee-grid">
            {feeStructure
              .filter(f => !f.id.includes('-half') && f.id !== 'half-day-header' && f.type !== 'header')
              .map(fee => (
                <div key={fee.id} className={`fee-item ${fee.type || ''}`}>
                  <div>
                    <div className="fee-name">{fee.name}</div>
                    <div className="fee-description">{fee.description}</div>
                  </div>
                  <div className="fee-amount">
                    {fee.amount === 0 ? 'Free' : `${fee.amount.toLocaleString()}/=`}
                  </div>
                </div>
              ))}
          </div>

          <div className="installment-section">
            <h3>Payment Installments (Full Day)</h3>
            <div className="installment-grid">
              <div className="installment-item">
                <div className="installment-type">New Student Total</div>
                <div className="installment-amount">2,135,000/=</div>
                <div className="installment-breakdown">
                  First Installment: 1,145,000/= | Second Installment: 980,000/=
                </div>
              </div>
              <div className="installment-item">
                <div className="installment-type">Continuing Student Total</div>
                <div className="installment-amount">1,975,000/=</div>
                <div className="installment-breakdown">
                  First Installment: 987,500/= | Second Installment: 987,500/=
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* HALF DAY PROGRAM */}
        <div className="program-section half-day">
          <div className="program-header">
            <h2>HALF DAY PROGRAM</h2>
            <div className="program-total">
              <span className="total-label">Total Fee for Continuing Student:</span>
              <span className="total-amount">1,575,000/=</span>
            </div>
          </div>
          
          <div className="fee-grid">
            {feeStructure
              .filter(f => f.id.includes('-half') && f.type !== 'header')
              .map(fee => (
                <div key={fee.id} className={`fee-item ${fee.type || ''}`}>
                  <div>
                    <div className="fee-name">{fee.name}</div>
                    <div className="fee-description">{fee.description}</div>
                  </div>
                  <div className="fee-amount">
                    {fee.amount === 0 ? 'Free' : `${fee.amount.toLocaleString()}/=`}
                  </div>
                </div>
              ))}
          </div>

          <div className="installment-section">
            <h3>Payment Installments (Half Day)</h3>
            <div className="installment-grid">
              <div className="installment-item">
                <div className="installment-type">Continuing Student Total</div>
                <div className="installment-amount">1,575,000/=</div>
                <div className="installment-breakdown">
                  First Installment: 787,500/= | Second Installment: 787,500/=
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ADDITIONAL INFO */}
      <div className="additional-info-section">
        <div className="info-card">
          <h3>FULL UNIFORM - 100,000/=</h3>
          <div className="uniform-grid">
            <div className="uniform-item">
              <span className="uniform-name">T-shirt</span>
              <span className="uniform-price">25,000/=</span>
            </div>
            <div className="uniform-item">
              <span className="uniform-name">Trouser / Skirt</span>
              <span className="uniform-price">40,000/=</span>
            </div>
            <div className="uniform-item">
              <span className="uniform-name">Sport Wear</span>
              <span className="uniform-price">35,000/=</span>
            </div>
          </div>
        </div>

        <div className="info-card">
          <h3>Family Discounts</h3>
          <div className="discount-grid">
            <div className="discount-item">
              <span className="discount-type">3rd Child</span>
              <span className="discount-amount">- 50,000/=</span>
            </div>
            <div className="discount-item">
              <span className="discount-type">4th Child</span>
              <span className="discount-amount">- 75,000/=</span>
            </div>
            <div className="discount-item">
              <span className="discount-type">5th Child & Above</span>
              <span className="discount-amount">- 80,000/=</span>
            </div>
          </div>
        </div>

        <div className="info-card">
          <h3><CreditCard size={18} /> Bank Payment Details</h3>
          <div className="bank-details">
            <div className="bank-item">
              <span className="bank-label">Account Name:</span>
              <span className="bank-value">DENIZ UPPER PRIMARY</span>
            </div>
            <div className="bank-item">
              <span className="bank-label">Account Number:</span>
              <span className="bank-value">0150028733-TZS</span>
            </div>
            <div className="bank-item">
              <span className="bank-label">Bank Name:</span>
              <span className="bank-value">EXIM BANK</span>
            </div>
          </div>
        </div>
      </div>

      <div className="payment-instructions">
        <h3>Payment Instructions</h3>
        <div className="instructions-content">
          <p><strong>Payment Methods:</strong> Bank Transfer, Mobile Money (M-Pesa, Tigo Pesa, Airtel Money), or Cash at school office</p>
          <p><strong>Important:</strong> Always include student name and admission number as payment reference</p>
          <p><strong>Contact:</strong> For any questions regarding fees, please contact the school administration</p>
        </div>
      </div>
    </div>
  );
};

// LALE Fee Structure Component
const LALEFeeStructure = ({ navigate }) => {
  const shareToWhatsApp = () => {
    const message = `LALE BUSTANI CHILDREN'S ACADEMY EDUCARE and TRAINING CENTRE
Everyone is an achiever
Tel: +255 779 206 080
Email: lalebustaniacademy@gmail.com
P.O BOX 2254, Mpendae - Zanzibar

FEE STRUCTURE 2026 (N)

ALL FACILITIES | BABY | PRE | KG 1 | KG 2
ADMISSION FEE: 150,000 | 150,000 | 150,000 | 150,000
STATIONERY: 120,000 | 150,000 | 160,000 | 170,000
ACTIVITIES FULL YEAR: 80,000 | 80,000 | 80,000 | 80,000
TUITION FEE: 720,000 | 720,000 | 720,000 | 720,000
MEALS: 720,000 | 720,000 | 720,000 | 720,000
MADRASA: ___ | 130,000 | 150,000 | 150,000
UNIFORMS: 100,000 | 100,000 | 100,000 | 100,000
CAUTION MONEY: 15,000 | 15,000 | 15,000 | 15,000
TOTAL FEES: 1,905,000 | 2,065,000 | 2,095,000 | 2,105,000

INSTALLMENTS:
BABY - 1st: 1,185,000 / 2nd: 720,000
PRE KG - 1st: 1,285,000 / 2nd: 780,000
KG 1 - 1st: 1,300,000 / 2nd: 795,000
KG 2 - 1st: 1,310,000 / 2nd: 795,000

BANK DETAILS
BANK NAME: EXIM BANK
ACCOUNT NAME: HOLISTIC EDUCATION OF ZANZIBAR
ACCOUNT NUMBER: 0150020984
CURRENCY: TANZANIAN SHILLINGS

NOTES:
APPLICATION FORM = 10,000 TSH
DISCOUNT 1 FAMILY: 3RD CHILD = 50,000 | 4TH CHILD = 70,000 | 5TH CHILD = 80,000
UNIFORMS: SKIRT 35,000, PINK T-SHIRT 25,000, TROUSER 35,000, BLUE T-SHIRT 25,000, SPORTS TROUSER 25,000, SPORTS T-SHIRT 15,000`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const feeData = {
    newAdmission: {
      baby: { admission: 150000, stationery: 120000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 0, uniforms: 100000, caution: 15000, total: 1905000 },
      pre: { admission: 150000, stationery: 150000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 130000, uniforms: 100000, caution: 15000, total: 2065000 },
      kg1: { admission: 150000, stationery: 160000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 150000, uniforms: 100000, caution: 15000, total: 2095000 },
      kg2: { admission: 150000, stationery: 170000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 150000, uniforms: 100000, caution: 15000, total: 2105000 },
    },
    oldAdmission: {
      baby: { stationery: 120000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 0, caution: 15000, total: 1655000 },
      pre: { stationery: 150000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 130000, caution: 15000, total: 1815000 },
      kg1: { stationery: 160000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 150000, caution: 15000, total: 1845000 },
      kg2: { stationery: 170000, activities: 80000, tuition: 720000, meals: 720000, madrasa: 150000, caution: 15000, total: 1855000 },
    },
    installments: {
      new: { baby: { first: 1185000, second: 720000 }, pre: { first: 1285000, second: 780000 }, kg1: { first: 1300000, second: 795000 }, kg2: { first: 1310000, second: 795000 } },
      old: { baby: { first: 935000, second: 720000 }, pre: { first: 1035000, second: 780000 }, kg1: { first: 1050000, second: 795000 }, kg2: { first: 1060000, second: 795000 } }
    }
  };

  const classes = ['baby', 'pre', 'kg1', 'kg2'];
  const classLabels = { baby: 'BABY', pre: 'PRE', kg1: 'KG 1', kg2: 'KG 2' };

  const formatCurrency = (amount) => {
    if (amount === 0) return '—';
    return amount.toLocaleString() + '/=';
  };

  return (
    <div className="fee-structure-page">
      <style>{`
        .lale-fee-page {
          padding: 1.5rem;
          max-width: 1200px;
          margin: 0 auto;
          min-height: 100vh;
        }
        .lale-header {
          background: linear-gradient(135deg, #e91e63 0%, #ad1457 100%);
          color: white;
          padding: 2rem;
          border-radius: 1rem;
          text-align: center;
          margin-bottom: 2rem;
          box-shadow: 0 4px 20px rgba(233, 30, 99, 0.3);
        }
        .lale-header h1 {
          font-size: 1.5rem;
          font-weight: 700;
          margin: 0 0 0.25rem;
        }
        .lale-header .motto {
          font-style: italic;
          font-size: 1rem;
          opacity: 0.9;
          margin-bottom: 0.75rem;
        }
        .lale-header .contact-info {
          font-size: 0.8rem;
          opacity: 0.85;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 1rem;
        }
        .lale-header .header-actions {
          display: flex;
          gap: 1rem;
          justify-content: center;
          margin-top: 1.5rem;
        }
        .lale-header .header-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.75rem 1.25rem;
          border-radius: 0.5rem;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s;
          border: none;
        }
        .lale-header .btn-back {
          background: rgba(255,255,255,0.2);
          color: white;
        }
        .lale-header .btn-back:hover {
          background: rgba(255,255,255,0.3);
        }
        .lale-header .btn-whatsapp {
          background: #25d366;
          color: white;
        }
        .lale-header .btn-whatsapp:hover {
          background: #128c7e;
        }
        .lale-section {
          background: white;
          border-radius: 1rem;
          overflow: hidden;
          box-shadow: 0 2px 12px rgba(0,0,0,0.1);
          margin-bottom: 1.5rem;
        }
        .lale-section-header {
          padding: 1rem 1.5rem;
          color: white;
          font-weight: 700;
          font-size: 1.1rem;
        }
        .lale-section-header.pink { background: linear-gradient(135deg, #e91e63 0%, #ad1457 100%); }
        .lale-section-header.teal { background: linear-gradient(135deg, #00897b 0%, #00695c 100%); }
        .lale-section-header.orange { background: linear-gradient(135deg, #ff8f00 0%, #e65100 100%); }
        .lale-section-header.blue { background: linear-gradient(135deg, #1565c0 0%, #0d47a1 100%); }
        .lale-section-content {
          padding: 1rem 1.5rem;
          overflow-x: auto;
        }
        .lale-fee-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 600px;
        }
        .lale-fee-table th, .lale-fee-table td {
          padding: 0.75rem;
          text-align: center;
          border: 1px solid #e2e8f0;
        }
        .lale-fee-table th {
          background: #f8fafc;
          font-weight: 600;
          color: #475569;
          font-size: 0.85rem;
        }
        .lale-fee-table td:first-child {
          text-align: left;
          font-weight: 500;
          color: #1e293b;
        }
        .lale-fee-table td {
          color: #1e293b;
        }
        .lale-fee-table .total-row {
          background: #fce4ec;
          font-weight: 700;
        }
        .lale-fee-table .total-row td {
          color: #ad1457;
        }
        .lale-bank-card {
          background: linear-gradient(135deg, #1e3a5f 0%, #0f4c81 100%);
          color: white;
          border-radius: 1rem;
          padding: 1.5rem;
          margin: 1rem 0;
        }
        .lale-bank-card h3 {
          margin: 0 0 1rem;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .lale-bank-item {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem 0;
          border-bottom: 1px solid rgba(255,255,255,0.2);
        }
        .lale-bank-item:last-child {
          border-bottom: none;
        }
        .lale-bank-label {
          opacity: 0.8;
        }
        .lale-bank-value {
          font-weight: 600;
        }
        .lale-notes {
          background: #fef3c7;
          border-left: 4px solid #f59e0b;
          padding: 1rem;
          margin: 1rem 0;
          border-radius: 0 0.5rem 0.5rem 0;
          font-size: 0.9rem;
          color: #92400e;
        }
        .lale-uniform-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 0.75rem;
          margin: 1rem 0;
        }
        .lale-uniform-item {
          background: #f8fafc;
          padding: 0.75rem;
          border-radius: 0.5rem;
          display: flex;
          justify-content: space-between;
        }
        .lale-uniform-name {
          color: #475569;
          font-weight: 500;
        }
        .lale-uniform-price {
          color: #ad1457;
          font-weight: 600;
        }
        @media (max-width: 768px) {
          .lale-fee-page { padding: 1rem; }
          .lale-header h1 { font-size: 1.25rem; }
          .lale-header .header-actions { flex-direction: column; }
          .lale-fee-table { font-size: 0.8rem; }
        }
      `}</style>

      <div className="lale-header">
        <h1>LALE BUSTANI CHILDREN'S ACADEMY<br/>EDUCARE and TRAINING CENTRE</h1>
        <div className="motto">"Everyone is an achiever"</div>
        <div className="contact-info">
          <span><Phone size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> +255 779 206 080</span>
          <span><Mail size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> lalebustaniacademy@gmail.com</span>
          <span><MapPin size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> P.O BOX 2254, Mpendae - Zanzibar</span>
        </div>
        <div className="header-actions">
          <button className="header-btn btn-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} /> Back
          </button>
          <button className="header-btn btn-whatsapp" onClick={shareToWhatsApp}>
            Share to WhatsApp
          </button>
        </div>
      </div>

      {/* NEW ADMISSION FEE STRUCTURE */}
      <div className="lale-section">
        <div className="lale-section-header pink">FEE STRUCTURE 2026 (N) - NEW ADMISSION</div>
        <div className="lale-section-content">
          <table className="lale-fee-table">
            <thead>
              <tr>
                <th>ALL FACILITIES</th>
                <th>BABY</th>
                <th>PRE</th>
                <th>KG 1</th>
                <th>KG 2</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>ADMISSION FEE</td><td>150,000/=</td><td>150,000/=</td><td>150,000/=</td><td>150,000/=</td></tr>
              <tr><td>STATIONERY</td><td>120,000/=</td><td>150,000/=</td><td>160,000/=</td><td>170,000/=</td></tr>
              <tr><td>ACTIVITIES FULL YEAR</td><td>80,000/=</td><td>80,000/=</td><td>80,000/=</td><td>80,000/=</td></tr>
              <tr><td>TUITION FEE</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td></tr>
              <tr><td>MEALS</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td></tr>
              <tr><td>MADRASA</td><td>—</td><td>130,000/=</td><td>150,000/=</td><td>150,000/=</td></tr>
              <tr><td>UNIFORMS</td><td>100,000/=</td><td>100,000/=</td><td>100,000/=</td><td>100,000/=</td></tr>
              <tr><td>CAUTION MONEY</td><td>15,000/=</td><td>15,000/=</td><td>15,000/=</td><td>15,000/=</td></tr>
              <tr className="total-row"><td>TOTAL FEES</td><td>1,905,000/=</td><td>2,065,000/=</td><td>2,095,000/=</td><td>2,105,000/=</td></tr>
            </tbody>
          </table>

          <h4 style={{ margin: '1.5rem 0 0.75rem', color: '#475569' }}>INSTALLMENTS</h4>
          <table className="lale-fee-table">
            <thead>
              <tr>
                <th>INSTALLMENT</th>
                <th>BABY</th>
                <th>PRE KG</th>
                <th>KG 1</th>
                <th>KG 2</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>1ST INSTALLMENT</td><td>1,185,000/=</td><td>1,285,000/=</td><td>1,300,000/=</td><td>1,310,000/=</td></tr>
              <tr><td>2ND INSTALLMENT</td><td>720,000/=</td><td>780,000/=</td><td>795,000/=</td><td>795,000/=</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* OLD ADMISSION FEE STRUCTURE */}
      <div className="lale-section">
        <div className="lale-section-header teal">FEE STRUCTURE 2026 (O) - OLD/EXISTING STUDENTS</div>
        <div className="lale-section-content">
          <table className="lale-fee-table">
            <thead>
              <tr>
                <th>ALL FACILITIES</th>
                <th>BABY</th>
                <th>PRE</th>
                <th>KG 1</th>
                <th>KG 2</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>STATIONERY</td><td>120,000/=</td><td>150,000/=</td><td>160,000/=</td><td>170,000/=</td></tr>
              <tr><td>ACTIVITIES FULL YEAR</td><td>80,000/=</td><td>80,000/=</td><td>80,000/=</td><td>80,000/=</td></tr>
              <tr><td>TUITION FEE</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td></tr>
              <tr><td>MEALS</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td><td>720,000/=</td></tr>
              <tr><td>MADRASA</td><td>—</td><td>130,000/=</td><td>150,000/=</td><td>150,000/=</td></tr>
              <tr><td>CAUTION MONEY</td><td>15,000/=</td><td>15,000/=</td><td>15,000/=</td><td>15,000/=</td></tr>
              <tr className="total-row"><td>TOTAL FEES</td><td>1,655,000/=</td><td>1,815,000/=</td><td>1,845,000/=</td><td>1,855,000/=</td></tr>
            </tbody>
          </table>

          <h4 style={{ margin: '1.5rem 0 0.75rem', color: '#475569' }}>INSTALLMENTS</h4>
          <table className="lale-fee-table">
            <thead>
              <tr>
                <th>INSTALLMENT</th>
                <th>BABY</th>
                <th>PRE KG</th>
                <th>KG 1</th>
                <th>KG 2</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>1ST INSTALLMENT</td><td>935,000/=</td><td>1,035,000/=</td><td>1,050,000/=</td><td>1,060,000/=</td></tr>
              <tr><td>2ND INSTALLMENT</td><td>720,000/=</td><td>780,000/=</td><td>795,000/=</td><td>795,000/=</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* BANK DETAILS */}
      <div className="lale-section">
        <div className="lale-section-header blue">BANK DETAILS</div>
        <div className="lale-section-content">
          <div className="lale-bank-card">
            <h3><CreditCard size={20} /> EXIM BANK</h3>
            <div className="lale-bank-item">
              <span className="lale-bank-label">Bank Name</span>
              <span className="lale-bank-value">EXIM BANK</span>
            </div>
            <div className="lale-bank-item">
              <span className="lale-bank-label">Account Name</span>
              <span className="lale-bank-value">HOLISTIC EDUCATION OF ZANZIBAR</span>
            </div>
            <div className="lale-bank-item">
              <span className="lale-bank-label">Account Number</span>
              <span className="lale-bank-value">0150020984</span>
            </div>
            <div className="lale-bank-item">
              <span className="lale-bank-label">Currency</span>
              <span className="lale-bank-value">TANZANIAN SHILLINGS</span>
            </div>
          </div>
        </div>
      </div>

      {/* NOTES & UNIFORMS */}
      <div className="lale-section">
        <div className="lale-section-header orange">NOTES & UNIFORMS</div>
        <div className="lale-section-content">
          <div className="lale-notes">
            <strong>APPLICATION FORM:</strong> 10,000 TSH
          </div>
          <div className="lale-notes">
            <strong>DISCOUNT (1 FAMILY):</strong> 3rd Child = 50,000/= | 4th Child = 70,000/= | 5th Child = 80,000/=
          </div>
          
          <h4 style={{ margin: '1.5rem 0 0.75rem', color: '#475569' }}>UNIFORMS</h4>
          <div className="lale-uniform-grid">
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Skirt</span>
              <span className="lale-uniform-price">35,000/=</span>
            </div>
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Pink T-Shirt</span>
              <span className="lale-uniform-price">25,000/=</span>
            </div>
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Trouser</span>
              <span className="lale-uniform-price">35,000/=</span>
            </div>
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Blue T-Shirt</span>
              <span className="lale-uniform-price">25,000/=</span>
            </div>
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Sports Trouser</span>
              <span className="lale-uniform-price">25,000/=</span>
            </div>
            <div className="lale-uniform-item">
              <span className="lale-uniform-name">Sports T-Shirt</span>
              <span className="lale-uniform-price">15,000/=</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Chain options available to the Director and Coordinator for toggling
// between fee structures. Each chain has its own independent fee structure:
//   LALE -> Lale Bustani (Baby/Pre/KG)
//   DLP  -> Deniz Lower Primary
//   DUP  -> Deniz Upper Primary
const DIRECTOR_FEE_CHAINS = [
  { value: 'LALE', label: 'LALE', color: '#e91e63' },
  { value: 'DLP', label: 'DLP', color: '#22c55e' },
  { value: 'DUP', label: 'DUP', color: '#3b82f6' },
];

// Toggle bar shown to the Director and Coordinator so they can switch
// between the LALE, DLP and DUP fee structures without leaving the page.
const FeeStructureToggle = ({ selectedChain, onChainChange }) => {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        marginBottom: '1.5rem',
        padding: '0.75rem 1rem',
        background: 'white',
        borderRadius: '0.75rem',
        boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
        flexWrap: 'wrap',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          color: '#64748b',
          fontWeight: '600',
          fontSize: '0.875rem',
        }}
      >
        <CreditCard size={16} />
        <span>Fee Structure:</span>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {DIRECTOR_FEE_CHAINS.map((chain) => {
          const isActive = selectedChain === chain.value;
          return (
            <button
              key={chain.value}
              onClick={() => onChainChange(chain.value)}
              style={{
                padding: '0.5rem 1.1rem',
                borderRadius: '0.5rem',
                border: isActive ? `2px solid ${chain.color}` : '1px solid #e2e8f0',
                background: isActive ? `${chain.color}15` : 'white',
                color: isActive ? chain.color : '#64748b',
                fontWeight: isActive ? '700' : '500',
                cursor: 'pointer',
                fontSize: '0.85rem',
                transition: 'all 0.2s',
              }}
            >
              {chain.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// Main FeeStructure Component - Routes to chain-specific structure
const FeeStructure = () => {
  const navigate = useNavigate();
  const currentUser = useSelector(selectCurrentUser);
  const userChain = currentUser?.chain?.toUpperCase();
  const userRole = currentUser?.role?.toLowerCase();

  // Directors and Coordinators can toggle between the LALE, DLP and DUP
  // fee structures.
  const canToggleChains = ['director', 'coordinator'].includes(userRole);
  const [selectedChain, setSelectedChain] = useState(
    ['LALE', 'DLP', 'DUP'].includes(userChain) ? userChain : 'LALE'
  );

  if (canToggleChains) {
    return (
      <div>
        <FeeStructureToggle
          selectedChain={selectedChain}
          onChainChange={setSelectedChain}
        />
        {selectedChain === 'DUP' && <DUPFeeStructure navigate={navigate} />}
        {selectedChain === 'DLP' && <DLPFeeStructure navigate={navigate} />}
        {selectedChain === 'LALE' && <LALEFeeStructure navigate={navigate} />}
      </div>
    );
  }

  // Show LALE fee structure for LALE chain users
  if (userChain === 'LALE') {
    return <LALEFeeStructure navigate={navigate} />;
  }

  // Show DLP fee structure for DLP chain users
  if (userChain === 'DLP') {
    return <DLPFeeStructure navigate={navigate} />;
  }

  // Default to DUP fee structure for all other chains
  return <DUPFeeStructure navigate={navigate} />;
};

export default FeeStructure;
