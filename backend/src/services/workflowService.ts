import { listSigners, generateSigningToken, updateSigner } from './signerService';
import { getDocumentById, updateDocument, getSignedFilePath } from './documentService';
import { sendSigningInvite, sendSignerStatusNotification, sendCompletionNotification, sendCancellationNotification } from './emailService';
import { logAction } from './auditService';
import { convertDocumentToPdfWithSignatures } from './conversionService';

export async function startWorkflow(documentId: string, ownerEmail: string, documentTitle: string): Promise<void> {
  const signers = await listSigners(documentId);
  if (signers.length === 0) throw new Error('No signers assigned to this document');

  await updateDocument(documentId, { status: 'pending' });

  // Check if sequential (all have different orderIndex > 0) or parallel
  const indices = signers.map(s => s.orderIndex);
  const isSequential = new Set(indices).size === indices.length && indices.every(i => i > 0);

  if (isSequential) {
    // Send invite only to first signer
    const first = signers.sort((a, b) => a.orderIndex - b.orderIndex)[0];
    await inviteSigner(first.id, documentTitle, ownerEmail);
  } else {
    // Send all invites in parallel
    for (const signer of signers) {
      await inviteSigner(signer.id, documentTitle, ownerEmail);
    }
  }

  await logAction(documentId, 'workflow_started', { metadata: { ownerEmail, signerCount: signers.length } });
}

export async function inviteSigner(
  signerId: string,
  documentTitle: string,
  ownerEmail: string
): Promise<void> {
  const token = await generateSigningToken(signerId);
  await updateSigner(signerId, { status: 'invited' });

  const signer = (await import('./signerService')).getSignerById(signerId);
  const s = await signer;
  if (!s) return;

  await sendSigningInvite(s.name, s.email, documentTitle, token, ownerEmail, s.message ?? undefined);
  await logAction(s.documentId, 'invite_sent', { signerId, metadata: { email: s.email } });
}

export async function onSignerCompleted(
  documentId: string,
  signerId: string,
  documentTitle: string,
  ownerEmail: string
): Promise<void> {
  const signers = await listSigners(documentId);
  const signedSigners = signers.filter(s => s.status === 'signed');
  const allSigned = signedSigners.length === signers.length;
  const justSigned = signers.find(s => s.id === signerId);

  if (allSigned) {
    await updateDocument(documentId, { status: 'completed' });
    await logAction(documentId, 'document_completed');

    // Convert non-PDF documents to PDF now that all signers are done
    const doc = await getDocumentById(documentId);
    if (doc) {
      const ext = doc.filename.split('.').pop()?.toLowerCase() ?? '';
      if (ext !== 'pdf') {
        try {
          const outputPath = getSignedFilePath(documentId);
          await convertDocumentToPdfWithSignatures(documentId, doc.filepath, doc.filename, outputPath);
          await updateDocument(documentId, { signedFilepath: outputPath });
        } catch (err) {
          console.error('PDF conversion failed, falling back to original:', err);
          await updateDocument(documentId, { signedFilepath: doc.filepath });
        }
      }
    }

    // Notify owner: all done + download link
    await sendCompletionNotification(ownerEmail, documentTitle, documentId).catch(console.error);
    return;
  }

  // Notify owner: one signer completed
  if (justSigned) {
    await sendSignerStatusNotification(
      ownerEmail,
      justSigned.name,
      documentTitle,
      documentId,
      signedSigners.length,
      signers.length
    ).catch(console.error);
  }

  // Check for sequential: find next signer
  const signed = justSigned;
  if (!signed) return;

  const pending = signers
    .filter(s => s.status === 'pending' && s.orderIndex > signed.orderIndex)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  if (pending.length > 0) {
    await updateDocument(documentId, { status: 'in_progress' });
    await inviteSigner(pending[0].id, documentTitle, ownerEmail);
  } else {
    await updateDocument(documentId, { status: 'in_progress' });
  }
}

export async function cancelWorkflow(documentId: string): Promise<void> {
  const doc = await getDocumentById(documentId);
  const allSigners = await listSigners(documentId);

  // Notify pending/invited/viewed signers before expiring them
  const pendingSigners = allSigners.filter(s => ['pending', 'invited', 'viewed'].includes(s.status));
  for (const s of pendingSigners) {
    await updateSigner(s.id, { status: 'expired' });
    if (doc) {
      sendCancellationNotification(s.name, s.email, doc.title, doc.ownerEmail).catch(console.error);
    }
  }

  await updateDocument(documentId, { status: 'rejected' });
  await logAction(documentId, 'workflow_cancelled');
}
