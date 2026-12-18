import React, { useRef, useState } from 'react';
import { Camera, Loader2, Plus, Trash2, Upload } from 'lucide-react';
import { Button, Input } from '../../components/ui/Primitives';
import { useUiStore } from '../../stores/useUiStore';
import { Resume, sanitizePhotoUrl } from '../../types/resume';

async function compressProfilePhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPG, PNG, or WebP image file.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });
    const size = 220;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing is unavailable in this browser.');

    const minSide = Math.min(img.width, img.height);
    const sx = Math.floor((img.width - minSide) / 2);
    const sy = Math.floor((img.height - minSide) / 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > 80000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface PersonalSectionFormProps {
  resume: Resume;
  onUpdate: (updater: (prev: Resume) => Resume) => void;
}

export const PersonalSectionForm: React.FC<PersonalSectionFormProps> = ({ resume, onUpdate }) => {
  const { addToast } = useUiStore();
  const [photoUploading, setPhotoUploading] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const p = resume.content.personal;
  const emailInvalid = Boolean(p.email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim());
  const safePhoto = sanitizePhotoUrl(p.photoUrl);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    try {
      const compressed = await compressProfilePhoto(file);
      onUpdate((prev) => {
        prev.content.personal.photoUrl = compressed;
        prev.design.showPhoto = true;
        return prev;
      });
      addToast({ title: 'Profile photo updated', variant: 'success' });
    } catch (err) {
      addToast({
        title: 'Could not upload photo',
        description: err instanceof Error ? err.message : 'Please select a valid image.',
        variant: 'error',
      });
    } finally {
      setPhotoUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="flex items-center gap-3.5">
          {safePhoto ? (
            <img
              src={safePhoto}
              alt="Resume profile"
              className={`h-14 w-14 border border-[var(--line-strong)] object-cover ${
                resume.design.photoShape === 'square'
                  ? 'rounded-sm'
                  : resume.design.photoShape === 'rounded'
                    ? 'rounded-xl'
                    : 'rounded-full'
              }`}
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-dashed border-[var(--line-strong)] bg-[var(--surface-subtle)] text-[var(--muted)]">
              <Camera className="h-5 w-5" />
            </div>
          )}
          <div>
            <div className="text-sm font-medium text-[var(--ink)]">Profile photo (optional)</div>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Auto-cropped &amp; compressed for photo templates, PDF &amp; Word. Recommended for EU/APAC roles; optional for US/UK.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handlePhotoChange(e)}
            className="hidden"
          />
          <Button
            size="sm"
            variant="secondary"
            disabled={photoUploading}
            onClick={() => photoInputRef.current?.click()}
          >
            {photoUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {safePhoto ? 'Replace' : 'Upload photo'}
          </Button>
          {safePhoto && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onUpdate((prev) => {
                  prev.content.personal.photoUrl = '';
                  return prev;
                })
              }
            >
              <Trash2 className="h-3.5 w-3.5 text-[var(--danger)]" />
              Remove
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Full name</label>
          <Input
            value={p.fullName}
            onChange={(e) =>
              onUpdate((prev) => {
                prev.content.personal.fullName = e.target.value;
                return prev;
              })
            }
            placeholder="Rohan Kulkarni"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
            Headline (optional)
          </label>
          <Input
            value={p.headline || ''}
            onChange={(e) =>
              onUpdate((prev) => {
                prev.content.personal.headline = e.target.value;
                return prev;
              })
            }
            placeholder="Final-Year CS Student · Full-Stack"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Email</label>
          <Input
            type="email"
            value={p.email}
            onChange={(e) =>
              onUpdate((prev) => {
                prev.content.personal.email = e.target.value;
                return prev;
              })
            }
            placeholder="you@domain.com"
          />
          {emailInvalid && (
            <p className="mt-1 text-xs text-[var(--danger)]">Enter a valid email address.</p>
          )}
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Phone</label>
          <Input
            value={p.phone || ''}
            onChange={(e) =>
              onUpdate((prev) => {
                prev.content.personal.phone = e.target.value;
                return prev;
              })
            }
            placeholder="+91 98200 12345"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">Location</label>
          <Input
            value={p.location || ''}
            onChange={(e) =>
              onUpdate((prev) => {
                prev.content.personal.location = e.target.value;
                return prev;
              })
            }
            placeholder="Pune, India"
          />
        </div>
      </div>

      <div className="border-t border-[var(--line)] pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold tracking-[0.05em] text-[var(--muted)] uppercase">
            Links (LinkedIn, GitHub, Portfolio)
          </span>
          <button
            type="button"
            onClick={() =>
              onUpdate((prev) => {
                prev.content.personal.links.push({ label: '', url: '' });
                return prev;
              })
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
          >
            <Plus className="h-3.5 w-3.5" />
            Add link
          </button>
        </div>
        <div className="space-y-2.5">
          {p.links.map((link, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2">
              <Input
                className="col-span-4"
                placeholder="Label (GitHub)"
                value={link.label}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.personal.links[idx].label = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                className="col-span-7"
                placeholder="https://github.com/username"
                value={link.url}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.personal.links[idx].url = e.target.value;
                    return prev;
                  })
                }
              />
              <button
                type="button"
                aria-label="Remove link"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content.personal.links.splice(idx, 1);
                    return prev;
                  })
                }
                className="col-span-1 flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
