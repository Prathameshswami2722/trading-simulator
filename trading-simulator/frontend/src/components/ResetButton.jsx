import { useState } from 'react';

/**
 * ResetButton Component
 * Provides a button to reset all trading data to initial state
 */
function ResetButton({ onReset }) {
  const [showConfirm, setShowConfirm] = useState(false);

  const handleReset = () => {
    onReset();
    setShowConfirm(false);
  };

  if (!showConfirm) {
    return (
      <button
        onClick={() => setShowConfirm(true)}
        className="px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors border border-gray-300"
      >
        Reset Data
      </button>
    );
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={handleReset}
        className="px-4 py-2 text-sm bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors"
      >
        Confirm Reset
      </button>
      <button
        onClick={() => setShowConfirm(false)}
        className="px-4 py-2 text-sm bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
      >
        Cancel
      </button>
    </div>
  );
}

export default ResetButton;
