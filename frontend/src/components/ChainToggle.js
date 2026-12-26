import React, { useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '../store/slices/authSlice';
import { Building, History } from 'lucide-react';

const SCHOOL_CHAINS = [
  { value: 'DUP', label: 'Deniz Upper Primary', color: '#3b82f6' },
  { value: 'DLP', label: 'Deniz Lower Primary', color: '#22c55e' },
  { value: 'LALE', label: 'Lale Bustan', color: '#f59e0b' },
];

function ChainToggle({ selectedChain, onChainChange, onHistoryClick }) {
  const currentUser = useSelector(selectCurrentUser);
  const userRole = currentUser?.role?.toLowerCase();
  const userChain = currentUser?.chain;

  // Only show for Director and Coordinator portals
  const canFilterChains = ['director', 'coordinator'].includes(userRole);

  // Default the chain to LALE for director/coordinator portals instead of
  // "All Chains". This avoids firing expensive all-chains queries on every
  // component open. We only auto-select ONCE per mount (guarded by a ref) so
  // that if the user deliberately picks "All Chains" afterwards, we don't
  // immediately override their choice.
  const didDefaultRef = useRef(false);
  useEffect(() => {
    if (!canFilterChains) return;
    if (didDefaultRef.current) return;
    didDefaultRef.current = true;
    // Only default when the page hasn't already chosen a chain.
    if (selectedChain === '' || selectedChain == null) {
      onChainChange('LALE');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canFilterChains]);

  if (!canFilterChains) {
    return null;
  }

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      marginBottom: '1.5rem',
      padding: '0.75rem 1rem',
      background: 'white',
      borderRadius: '0.75rem',
      boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
      flexWrap: 'wrap'
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        color: '#64748b',
        fontWeight: '600',
        fontSize: '0.875rem'
      }}>
        <Building size={16} />
        <span>Chain:</span>
      </div>
      
      <div style={{
        display: 'flex',
        gap: '0.5rem',
        flexWrap: 'wrap'
      }}>
        <button
          onClick={() => onChainChange('')}
          style={{
            padding: '0.4rem 0.85rem',
            borderRadius: '0.5rem',
            border: selectedChain === '' ? '2px solid #0ea5e9' : '1px solid #e2e8f0',
            background: selectedChain === '' ? '#f0f9ff' : 'white',
            color: selectedChain === '' ? '#0369a1' : '#64748b',
            fontWeight: selectedChain === '' ? '600' : '400',
            cursor: 'pointer',
            fontSize: '0.8rem',
            transition: 'all 0.2s'
          }}
        >
          All Chains
        </button>
        
        {SCHOOL_CHAINS.map(chain => (
          <button
            key={chain.value}
            onClick={() => onChainChange(chain.value)}
            style={{
              padding: '0.4rem 0.85rem',
              borderRadius: '0.5rem',
              border: selectedChain === chain.value ? `2px solid ${chain.color}` : '1px solid #e2e8f0',
              background: selectedChain === chain.value ? `${chain.color}15` : 'white',
              color: selectedChain === chain.value ? chain.color : '#64748b',
              fontWeight: selectedChain === chain.value ? '600' : '400',
              cursor: 'pointer',
              fontSize: '0.8rem',
              transition: 'all 0.2s'
            }}
          >
            {chain.label}
          </button>
        ))}

        {/* History button - replaces the old "Olgun Boys" chain filter. Only
            rendered when the parent wires up onHistoryClick (e.g. the Financial
            Report), so other pages using ChainToggle are unaffected. */}
        {onHistoryClick && (
          <button
            onClick={onHistoryClick}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.85rem',
              borderRadius: '0.5rem',
              border: '1px solid #e2e8f0',
              background: 'white',
              color: '#7c3aed',
              fontWeight: '600',
              cursor: 'pointer',
              fontSize: '0.8rem',
              transition: 'all 0.2s'
            }}
            title="View fee edit history"
          >
            <History size={14} />
            History
          </button>
        )}
      </div>
    </div>
  );
}

export default ChainToggle;
