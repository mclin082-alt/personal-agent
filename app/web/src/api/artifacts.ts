import {
  type ArtifactFormat,
  type ArtifactSummary,
  type ArtifactView,
  artifactListResponseSchema,
  artifactViewSchema,
} from '@pa/domain';

/** Libraries documents: list, read, delete, and download links. */
export async function fetchArtifacts(): Promise<ArtifactSummary[]> {
  const res = await fetch('/api/artifacts', { credentials: 'same-origin' });
  if (!res.ok) throw new Error('artifacts');
  return artifactListResponseSchema.parse(await res.json()).artifacts;
}

export async function fetchArtifact(id: string): Promise<ArtifactView> {
  const res = await fetch(`/api/artifacts/${id}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(res.status === 404 ? 'not_found' : 'artifacts');
  return artifactViewSchema.parse(await res.json());
}

export async function deleteArtifact(id: string): Promise<void> {
  const res = await fetch(`/api/artifacts/${id}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new Error('artifacts');
}

export const downloadUrl = (id: string, format: ArtifactFormat) =>
  `/api/artifacts/${id}/download?format=${format}`;
