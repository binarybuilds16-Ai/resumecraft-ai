import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Textarea } from '../../components/ui/Primitives';
import { createId, Resume, SectionKey } from '../../types/resume';
import { BulletEditorList } from './BulletEditorList';
import { PersonalSectionForm } from './PersonalSectionForm';
import { SummarySectionForm } from './SummarySectionForm';

interface BuilderSectionFormsProps {
  resume: Resume;
  activeSection: SectionKey;
  onUpdate: (updater: (prev: Resume) => Resume) => void;
}

export const BuilderSectionForms: React.FC<BuilderSectionFormsProps> = ({
  resume,
  activeSection,
  onUpdate,
}) => {
  if (activeSection === 'personal') {
    return <PersonalSectionForm resume={resume} onUpdate={onUpdate} />;
  }

  if (activeSection === 'summary') {
    return <SummarySectionForm resume={resume} onUpdate={onUpdate} />;
  }

  if (activeSection === 'experience' || activeSection === 'internships' || activeSection === 'research') {
    const items = resume.content[activeSection];
    const singular =
      activeSection === 'experience' ? 'role' : activeSection === 'internships' ? 'internship' : 'research role';

    return (
      <div className="space-y-4">
        {items.map((item, idx) => (
          <div key={item.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--muted)]">
                #{idx + 1} · {item.role || `Untitled ${singular}`}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content[activeSection] = prev.content[activeSection].filter((x) => x.id !== item.id);
                    return prev;
                  })
                }
                className="text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Role / Title"
                value={item.role}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].role = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Organisation / Company"
                value={item.org}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].org = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Start (e.g. May 2025)"
                value={item.start}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].start = e.target.value;
                    return prev;
                  })
                }
              />
              <div className="flex items-center gap-2">
                <Input
                  placeholder="End (e.g. Jul 2025)"
                  disabled={Boolean(item.current)}
                  value={item.current ? 'Present' : item.end || ''}
                  onChange={(e) =>
                    onUpdate((prev) => {
                      prev.content[activeSection][idx].end = e.target.value;
                      return prev;
                    })
                  }
                />
                <label className="flex shrink-0 items-center gap-1.5 text-xs text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={Boolean(item.current)}
                    onChange={(e) =>
                      onUpdate((prev) => {
                        prev.content[activeSection][idx].current = e.target.checked;
                        if (e.target.checked) prev.content[activeSection][idx].end = 'Present';
                        return prev;
                      })
                    }
                  />
                  Current
                </label>
              </div>
              <Input
                className="sm:col-span-2"
                placeholder="Location (optional)"
                value={item.location || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].location = e.target.value;
                    return prev;
                  })
                }
              />
            </div>

            <BulletEditorList
              bullets={item.bullets}
              context={{ role: item.role, org: item.org }}
              onChange={(nextBullets) =>
                onUpdate((prev) => {
                  prev.content[activeSection][idx].bullets = nextBullets;
                  return prev;
                })
              }
            />
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content[activeSection].push({
                id: createId(activeSection.slice(0, 3)),
                role: '',
                org: '',
                start: '',
                end: '',
                bullets: [{ id: createId('bul'), text: '' }],
              });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add {singular}
        </Button>
      </div>
    );
  }

  if (activeSection === 'education') {
    return (
      <div className="space-y-4">
        {resume.content.education.map((edu, idx) => (
          <div key={edu.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--muted)]">
                #{idx + 1} · {edu.degree || 'Education entry'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content.education = prev.content.education.filter((x) => x.id !== edu.id);
                    return prev;
                  })
                }
                className="text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Degree / Program"
                value={edu.degree}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.education[idx].degree = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="University / Institution"
                value={edu.school}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.education[idx].school = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Start (e.g. Aug 2022)"
                value={edu.start || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.education[idx].start = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="End / Expected (e.g. May 2026)"
                value={edu.end || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.education[idx].end = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                className="sm:col-span-2"
                placeholder="Grade / CGPA (optional)"
                value={edu.grade || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.education[idx].grade = e.target.value;
                    return prev;
                  })
                }
              />
            </div>

            <BulletEditorList
              bullets={edu.bullets}
              context={{ role: edu.degree, org: edu.school }}
              placeholder="Relevant coursework, thesis title, or academic honors..."
              onChange={(nextBullets) =>
                onUpdate((prev) => {
                  prev.content.education[idx].bullets = nextBullets;
                  return prev;
                })
              }
            />
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content.education.push({
                id: createId('edu'),
                degree: '',
                school: '',
                start: '',
                end: '',
                grade: '',
                bullets: [],
              });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add education
        </Button>
      </div>
    );
  }

  if (activeSection === 'projects') {
    return (
      <div className="space-y-4">
        {resume.content.projects.map((proj, idx) => (
          <div key={proj.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--muted)]">
                #{idx + 1} · {proj.name || 'Project'}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content.projects = prev.content.projects.filter((x) => x.id !== proj.id);
                    return prev;
                  })
                }
                className="text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Project name"
                value={proj.name}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.projects[idx].name = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Your role (optional)"
                value={proj.role || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.projects[idx].role = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Timeline (e.g. Jan 2026 – Apr 2026)"
                value={proj.date || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.projects[idx].date = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Project URL (optional)"
                value={proj.link || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.projects[idx].link = e.target.value;
                    return prev;
                  })
                }
              />
            </div>

            <BulletEditorList
              bullets={proj.bullets}
              context={{ role: proj.role || proj.name }}
              placeholder="Explain what you built, tools used, and verified users/outcomes..."
              onChange={(nextBullets) =>
                onUpdate((prev) => {
                  prev.content.projects[idx].bullets = nextBullets;
                  return prev;
                })
              }
            />
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content.projects.push({
                id: createId('proj'),
                name: '',
                role: '',
                date: '',
                link: '',
                bullets: [{ id: createId('bul'), text: '' }],
              });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add project
        </Button>
      </div>
    );
  }

  if (activeSection === 'skills') {
    return (
      <div className="space-y-4">
        {resume.content.skills.map((group, idx) => (
          <div key={group.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-2">
              <Input
                placeholder="Category (e.g. Clinical & Regulatory, Languages)"
                value={group.group}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.skills[idx].group = e.target.value;
                    return prev;
                  })
                }
              />
              <button
                type="button"
                aria-label="Remove skill group"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content.skills = prev.content.skills.filter((x) => x.id !== group.id);
                    return prev;
                  })
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--muted)]">
                Comma-separated skills
              </label>
              <Textarea
                rows={2}
                value={group.items.join(', ')}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.skills[idx].items = e.target.value
                      .split(',')
                      .map((s) => s.replace(/^\s+/, ''));
                    return prev;
                  })
                }
                onBlur={() =>
                  onUpdate((prev) => {
                    prev.content.skills[idx].items = prev.content.skills[idx].items
                      .map((s) => s.trim())
                      .filter(Boolean);
                    return prev;
                  })
                }
                placeholder="TypeScript, React, SQL, PostgreSQL"
              />
            </div>
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content.skills.push({ id: createId('sk'), group: '', items: [] });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add skill group
        </Button>
      </div>
    );
  }

  if (activeSection === 'certifications') {
    return (
      <div className="space-y-4">
        {resume.content.certifications.map((cert, idx) => (
          <div key={cert.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--muted)]">Certification #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content.certifications = prev.content.certifications.filter((x) => x.id !== cert.id);
                    return prev;
                  })
                }
                className="text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Certification name (e.g. ICH-GCP E6(R2))"
                value={cert.name}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.certifications[idx].name = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Issuing organization"
                value={cert.issuer || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.certifications[idx].issuer = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Date (e.g. Mar 2026)"
                value={cert.date || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.certifications[idx].date = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Credential ID (optional)"
                value={cert.credentialId || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content.certifications[idx].credentialId = e.target.value;
                    return prev;
                  })
                }
              />
            </div>
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content.certifications.push({ id: createId('cert'), name: '', issuer: '', date: '' });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add certification
        </Button>
      </div>
    );
  }

  if (
    activeSection === 'achievements' ||
    activeSection === 'languages' ||
    activeSection === 'publications' ||
    activeSection === 'references'
  ) {
    const list = resume.content[activeSection];
    return (
      <div className="space-y-4">
        {list.map((item, idx) => (
          <div key={item.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--muted)]">Entry #{idx + 1}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdate((prev) => {
                    prev.content[activeSection] = prev.content[activeSection].filter((x) => x.id !== item.id);
                    return prev;
                  })
                }
                className="text-xs font-medium text-[var(--danger)] hover:underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Title"
                value={item.title}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].title = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Subtitle / Venue / Proficiency (optional)"
                value={item.subtitle || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].subtitle = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Date (optional)"
                value={item.date || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].date = e.target.value;
                    return prev;
                  })
                }
              />
              <Input
                placeholder="Details (optional)"
                value={item.details || ''}
                onChange={(e) =>
                  onUpdate((prev) => {
                    prev.content[activeSection][idx].details = e.target.value;
                    return prev;
                  })
                }
              />
            </div>
          </div>
        ))}

        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            onUpdate((prev) => {
              prev.content[activeSection].push({ id: createId(activeSection.slice(0, 3)), title: '' });
              return prev;
            })
          }
        >
          <Plus className="h-4 w-4" />
          Add entry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {resume.content.custom.map((sec, idx) => (
        <div key={sec.id} className="space-y-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <Input
              placeholder="Custom section heading (e.g. Volunteer Leadership)"
              value={sec.title}
              onChange={(e) =>
                onUpdate((prev) => {
                  prev.content.custom[idx].title = e.target.value;
                  return prev;
                })
              }
            />
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => {
                  prev.content.custom = prev.content.custom.filter((x) => x.id !== sec.id);
                  return prev;
                })
              }
              className="shrink-0 text-xs font-medium text-[var(--danger)] hover:underline"
            >
              Remove
            </button>
          </div>
          <BulletEditorList
            bullets={sec.bullets}
            onChange={(nextBullets) =>
              onUpdate((prev) => {
                prev.content.custom[idx].bullets = nextBullets;
                return prev;
              })
            }
          />
        </div>
      ))}
      <Button
        variant="secondary"
        className="w-full"
        onClick={() =>
          onUpdate((prev) => {
            prev.content.custom.push({
              id: createId('cus'),
              title: 'Leadership & Volunteering',
              bullets: [{ id: createId('bul'), text: '' }],
            });
            return prev;
          })
        }
      >
        <Plus className="h-4 w-4" />
        Add custom section
      </Button>
    </div>
  );
};
