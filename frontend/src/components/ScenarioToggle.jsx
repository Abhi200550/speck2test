import React from 'react';

const ScenarioToggle = ({ value, onChange }) => {
    return (
        <div className="flex border rounded-lg overflow-hidden w-fit shadow-sm">
            <button
                onClick={() => onChange('positive')}
                className={`px-4 py-2 text-sm font-medium transition-colors ${value === 'positive'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
            >
                Positive
            </button>
            <button
                onClick={() => onChange('negative')}
                className={`px-4 py-2 text-sm font-medium transition-colors ${value === 'negative'
                        ? 'bg-red-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
            >
                Negative
            </button>
            <button
                onClick={() => onChange('all')}
                className={`px-4 py-2 text-sm font-medium transition-colors ${value === 'all'
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
            >
                All
            </button>
        </div>
    );
};

export default ScenarioToggle;
