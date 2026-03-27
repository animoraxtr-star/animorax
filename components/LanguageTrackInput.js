import { useState } from 'react';

function safeFileName(value) {
  const raw = String(value || '').trim();
  const parts = raw.split(/[\\/]/);
  return parts[parts.length - 1] || '';
}

export default function LanguageTrackInput({
  label,
  extension,
  items = [],
  onChange,
  languagePlaceholder,
  filePlaceholder,
}) {
  const [language, setLanguage] = useState('');
  const [file, setFile] = useState('');
  const [error, setError] = useState('');

  const handleAdd = () => {
    const nextLanguage = String(language || '').trim();
    const nextFile = safeFileName(file);

    if (!nextLanguage || !nextFile) {
      setError('Dil ve dosya adi zorunlu.');
      return;
    }

    if (!nextFile.toLowerCase().endsWith(extension)) {
      setError(`Dosya ${extension} uzantisinda olmali.`);
      return;
    }

    const lowerLang = nextLanguage.toLowerCase();
    if (items.some((item) => String(item.language || '').trim().toLowerCase() === lowerLang)) {
      setError('Bu dil zaten eklendi.');
      return;
    }

    onChange([
      ...items,
      {
        language: nextLanguage,
        file: nextFile,
      },
    ]);

    setLanguage('');
    setFile('');
    setError('');
  };

  const handleRemove = (index) => {
    onChange(items.filter((_, itemIndex) => itemIndex !== index));
  };

  const onEnter = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleAdd();
    }
  };

  return (
    <div className="space-y-2 rounded-2xl border border-white/10 bg-black/20 p-4">
      <p className="text-sm font-medium text-zinc-100">{label}</p>

      <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
        <input
          type="text"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          onKeyDown={onEnter}
          className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white outline-none transition focus:border-[#E50914]"
          placeholder={languagePlaceholder}
        />

        <input
          type="text"
          value={file}
          onChange={(event) => setFile(event.target.value)}
          onKeyDown={onEnter}
          className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-white outline-none transition focus:border-[#E50914]"
          placeholder={filePlaceholder}
        />

        <button
          type="button"
          onClick={handleAdd}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:border-[#E50914] hover:text-white"
        >
          Ekle
        </button>
      </div>

      {error ? <p className="text-xs text-red-200">{error}</p> : null}

      {items.length ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {items.map((item, index) => (
            <span
              key={`${item.language}-${item.file}`}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200"
            >
              {item.language} - {item.file}
              <button
                type="button"
                onClick={() => handleRemove(index)}
                className="rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] text-zinc-300 transition hover:border-red-400 hover:text-red-200"
                aria-label={`${item.language} kaydini sil`}
              >
                Sil
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-zinc-400">Henuz eklenmedi.</p>
      )}
    </div>
  );
}
