import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface AttachmentInput {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
}

const extractionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    documentClassifications: {
      type: Type.ARRAY,
      description: 'Classification of every explicitly selected attachment.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'The exact attachment id provided in the prompt.' },
          category: {
            type: Type.STRING,
            description: 'One of: ID_DOCUMENT, RESIDENCE_PHOTO, BUSINESS_PHOTO, UTILITY_BILL, BANK_ITR_DOC, OTHER',
          },
          summary: { type: Type.STRING, description: 'Brief 3-6 word description of what the document or photo shows.' },
        },
        required: ['id', 'category', 'summary'],
      },
    },
    meta: {
      type: Type.OBJECT,
      properties: {
        caseReferenceNo: { type: Type.STRING },
        visitDate: { type: Type.STRING, description: 'YYYY-MM-DD format if explicitly stated' },
        verifierName: { type: Type.STRING },
      },
    },
    general: {
      type: Type.OBJECT,
      properties: {
        applicantName: { type: Type.STRING },
        fatherOrHusbandName: { type: Type.STRING },
        gender: { type: Type.STRING, description: 'Male, Female, or Other' },
        residentStatus: { type: Type.STRING, description: 'Resident Indian or NRI' },
        panNo: { type: Type.STRING, description: '10-char uppercase PAN number if found' },
        aadhaarLast4: { type: Type.STRING, description: 'ONLY the last 4 digits of Aadhaar number for privacy' },
        dob: { type: Type.STRING, description: 'YYYY-MM-DD format if available' },
        qualification: { type: Type.STRING },
        maritalStatus: { type: Type.STRING, description: 'Single, Married, Divorced, or Widowed' },
        spouseWorking: { type: Type.STRING, description: 'Yes, No, or NA' },
        employmentType: { type: Type.STRING, description: 'Salaried, Business, or Self-Employed Professional' },
      },
    },
    residence: {
      type: Type.OBJECT,
      properties: {
        addressTallied: { type: Type.STRING, description: 'Yes or No' },
        fullAddress: { type: Type.STRING },
        landmark: { type: Type.STRING },
        stayingSinceYears: { type: Type.STRING, description: 'Numeric years as string, e.g. 5' },
        namePlateSeen: { type: Type.STRING, description: 'Yes or No' },
        natureOfResidence: { type: Type.STRING, description: 'Owned, Rented, Family, PG, or Company Provided' },
        monthlyRent: { type: Type.STRING, description: 'Numeric rent amount in INR if rented, else empty' },
        typeOfResidence: { type: Type.STRING, description: 'Flat, Independent House, Row House, Builder Floor, or Chawl' },
        personContacted: { type: Type.STRING },
        personRelation: { type: Type.STRING },
        localityType: { type: Type.STRING, description: 'Posh, Middle Class, Lower Middle, Commercial, or Rural' },
        livingStandard: { type: Type.STRING, description: 'High, Satisfactory, Average, or Poor' },
        assetsSeen: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List from: TV, AC, Fridge, Washing Machine, Sofa, Laptop, Wi-Fi',
        },
        vehicleDetails: { type: Type.STRING },
        totalFamilyMembers: { type: Type.STRING },
        earningMembers: { type: Type.STRING },
        neighbour1Name: { type: Type.STRING },
        neighbour1Confirmation: { type: Type.STRING, description: 'Confirmed, Not Confirmed, or Refused' },
        neighbour2Name: { type: Type.STRING },
        neighbour2Confirmation: { type: Type.STRING, description: 'Confirmed, Not Confirmed, or Refused' },
        verifierRemarks: {
          type: Type.STRING,
          description: 'Formal, error-free Indian banking FI residence remarks strictly in UPPERCASE.',
        },
        supervisorName: { type: Type.STRING },
        status: { type: Type.STRING, description: 'POSITIVE, NEGATIVE, or REFER' },
      },
    },
    business: {
      type: Type.OBJECT,
      properties: {
        firmName: { type: Type.STRING },
        businessAddress: { type: Type.STRING },
        ownership: { type: Type.STRING, description: 'Owned, Rented, Leased, or Shared' },
        businessRent: { type: Type.STRING },
        yearsInBusiness: { type: Type.STRING },
        employeesCount: { type: Type.STRING },
        natureOfBusiness: { type: Type.STRING },
        businessRemarks: {
          type: Type.STRING,
          description: 'Formal, error-free Indian banking FI business/employment remarks strictly in UPPERCASE.',
        },
        supervisorStatus: { type: Type.STRING, description: 'POSITIVE, NEGATIVE, or REFER' },
      },
    },
    bankItr: {
      type: Type.OBJECT,
      properties: {
        bankName: { type: Type.STRING },
        accountNo: { type: Type.STRING },
        statementTallied: { type: Type.STRING, description: 'Yes or No' },
        itrRecords: {
          type: Type.ARRAY,
          description: 'Up to 3 assessment years of ITR records',
          items: {
            type: Type.OBJECT,
            properties: {
              assessmentYear: { type: Type.STRING, description: 'e.g. 2024-25' },
              filingDate: { type: Type.STRING, description: 'DD-MM-YYYY or YYYY-MM-DD' },
              totalIncome: { type: Type.STRING, description: 'Numeric INR amount' },
            },
          },
        },
        overallStatus: { type: Type.STRING, description: 'POSITIVE, NEGATIVE, or REFER' },
      },
    },
    customFieldValues: {
      type: Type.ARRAY,
      description: 'Extracted values ONLY for custom placeholders explicitly requested in customPlaceholders.',
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING, description: 'Exact custom placeholder name' },
          value: { type: Type.STRING, description: 'Extracted value from input, or empty string if absent' },
        },
        required: ['key', 'value'],
      },
    },
  },
  required: ['documentClassifications', 'meta', 'general', 'residence', 'business', 'bankItr', 'customFieldValues'],
};

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODELS = ['gemini-3.1-flash-lite'] as const;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      model: PRIMARY_MODEL,
    });
  });

  app.post('/api/extract', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Please configure your Gemini API key in the AI Studio Secrets panel.',
        });
      }

      const {
        rawNotes = '',
        formatName = '',
        formatPlaceholders = [],
        targetSections = [],
        targetFields = [],
        customPlaceholders = [],
        attachments = [],
        mode = 'combined',
      } = req.body as {
        rawNotes?: string;
        formatName?: string;
        formatPlaceholders?: string[];
        targetSections?: string[];
        targetFields?: string[];
        customPlaceholders?: string[];
        attachments?: AttachmentInput[];
        mode?: 'text-only' | 'combined';
      };

      const cleanPlaceholders = Array.isArray(formatPlaceholders)
        ? formatPlaceholders.map((p) => String(p).trim()).filter(Boolean)
        : [];

      if (cleanPlaceholders.length === 0) {
        return res.status(400).json({
          error: 'Upload or define a custom format with {placeholders} before running AI extraction.',
        });
      }

      const VALID_SECTIONS = ['general', 'residence', 'business', 'bankItr'] as const;
      const effectiveTargetSections = Array.isArray(targetSections)
        ? targetSections.filter((s): s is (typeof VALID_SECTIONS)[number] =>
            (VALID_SECTIONS as readonly string[]).includes(s),
          )
        : [];
      const cleanTargetFields = Array.isArray(targetFields)
        ? targetFields.map((f) => String(f).trim()).filter(Boolean)
        : [];
      const cleanCustomPlaceholders = Array.isArray(customPlaceholders)
        ? customPlaceholders.map((k) => String(k).trim()).filter(Boolean)
        : [];

      if (effectiveTargetSections.length === 0 && cleanTargetFields.length === 0 && cleanCustomPlaceholders.length === 0) {
        return res.status(400).json({
          error: 'Select at least one target section or custom placeholder from your format before extracting.',
        });
      }

      const untargetedSections = VALID_SECTIONS.filter((s) => !effectiveTargetSections.includes(s));
      const effectiveAttachments = mode === 'text-only' || !Array.isArray(attachments) ? [] : attachments;

      if (mode === 'text-only' && !rawNotes.trim()) {
        return res.status(400).json({
          error: 'Please paste WhatsApp notes or raw text before clicking Extract from Text.',
        });
      }

      if (!rawNotes.trim() && effectiveAttachments.length === 0) {
        return res.status(400).json({
          error: 'Please paste WhatsApp notes or select at least one uploaded document/photo before running AI extraction.',
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      const attachmentManifest = effectiveAttachments
        .map((a, idx) => `${idx + 1}. id="${a.id}", filename="${a.name}", mimeType="${a.mimeType}"`)
        .join('\n');

      const sourceModeNote =
        mode === 'text-only'
          ? 'EXTRACTION MODE: TEXT-ONLY (WhatsApp / raw field notes only). Return an empty array [] for documentClassifications.'
          : 'EXTRACTION MODE: COMBINED (Pasted WhatsApp text + explicitly selected uploaded files). Synthesize facts ONLY from the provided text and listed files.';

      parts.push({
        text: `You are a precision Indian Loan Field Investigation (FI / RCU) data extractor working strictly against the user's custom format "${formatName || 'Custom Format'}".

${sourceModeNote}

STRICT CUSTOM-FORMAT ISOLATION RULES:
1. USER FORMAT PLACEHOLDERS: [${cleanPlaceholders.map((p) => `{${p}}`).join(', ')}]
2. ALLOWED TARGET FIELDS ONLY: [${cleanTargetFields.join(', ') || 'None'}]
3. ALLOWED CUSTOM PLACEHOLDERS ONLY (return inside customFieldValues array): [${cleanCustomPlaceholders.join(', ') || 'None'}]
4. UNTARGETED SECTIONS (MUST return empty object {}): [${untargetedSections.join(', ') || 'None'}]
5. DO NOT FILL ANY UNREQUESTED FIELD: For every field NOT listed in ALLOWED TARGET FIELDS ONLY, return "" (or [] for arrays / {} for untargeted sections).
6. DO NOT GUESS OR FABRICATE: If data for a requested field is NOT explicitly present in the provided notes or attached files, return "" — NEVER guess, infer defaults, or write "N/A".
7. MULTILINGUAL NOTES: Accurately understand Hindi (Devanagari), Hinglish ("kiraya", "pichle X saal se", "padosi", "dukaan", "pita ka naam"), and English WhatsApp notes.
8. PRIVACY MASKING: If aadhaarLast4 is requested, extract ONLY the last 4 digits (e.g. "4829"). Never output a full 12-digit Aadhaar number.
9. FORMAL UPPERCASE REMARKS: Only if residence.verifierRemarks or business.businessRemarks is explicitly listed in ALLOWED TARGET FIELDS ONLY and remarks exist in the input, rewrite them into crisp, formal Indian banking FI English in UPPERCASE.
10. DOCUMENT CLASSIFICATION: Classify ONLY the attachments listed below (if any).

ATTACHED FILES MANIFEST:
${attachmentManifest || 'None'}

RAW WHATSAPP NOTES / FIELD TEXT:
${rawNotes || '(No text notes provided — extract strictly from the selected attached files.)'}`,
      });

      for (const att of effectiveAttachments) {
        if (att.base64Data && att.mimeType) {
          parts.push({
            text: `--- Attachment id="${att.id}" (${att.name}) ---`,
          });
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        }
      }

      const candidateModels = [PRIMARY_MODEL, ...FALLBACK_MODELS];
      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let usedModel: string = PRIMARY_MODEL;
      let lastError: unknown = null;

      for (const modelName of candidateModels) {
        try {
          response = await ai.models.generateContent({
            model: modelName,
            contents: { parts },
            config: {
              responseMimeType: 'application/json',
              responseSchema: extractionResponseSchema,
            },
          });
          usedModel = modelName;
          break;
        } catch (modelErr: unknown) {
          lastError = modelErr;
          const msg = modelErr instanceof Error ? modelErr.message : String(modelErr);
          const isRetryableModelErr =
            msg.includes('429') ||
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('404') ||
            msg.includes('NOT_FOUND') ||
            msg.includes('503') ||
            msg.includes('UNAVAILABLE');
          if (!isRetryableModelErr) {
            throw modelErr;
          }
          console.warn(`Model ${modelName} unavailable/rate-limited, trying next candidate...`);
        }
      }

      if (!response) {
        throw lastError ?? new Error('All configured Gemini models failed to respond.');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty response. Please try again.' });
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      // Convert customFieldValues array into a clean key->value map for client merge
      const customFields: Record<string, string> = {};
      if (Array.isArray(parsed.customFieldValues)) {
        for (const entry of parsed.customFieldValues as Array<{ key?: string; value?: string }>) {
          if (entry && typeof entry.key === 'string' && typeof entry.value === 'string' && entry.value.trim()) {
            customFields[entry.key.trim()] = entry.value.trim();
          }
        }
      }

      return res.json({
        data: {
          ...parsed,
          customFields,
        },
        model: usedModel,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected extraction error';
      console.error('Gemini extraction error:', err);

      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error:
            'Gemini free-tier quota reached for this API key. Please wait for the quota to reset or select a billing-enabled API key in Settings > Secrets.',
        });
      }
      if (message.includes('503') || message.includes('UNAVAILABLE')) {
        return res.status(503).json({
          error:
            'Gemini AI service is temporarily experiencing high demand. Please retry in a few seconds.',
        });
      }
      if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        return res.status(401).json({
          error:
            'Gemini API key was rejected. Please verify or re-select your API key in Settings > Secrets.',
        });
      }
      return res.status(500).json({
        error: `AI extraction failed: ${message}`,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (id.endsWith('/dist/client/client.mjs') || id === '/@vite/client') {
              const patched = code.replace(
                'const createWebSocketModuleRunnerTransport = (options) => {',
                'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, async disconnect() {}, send() {} });\nconst _unusedCreateWebSocketModuleRunnerTransport = (options) => {',
              );
              return {
                code: patched,
                map: null,
              };
            }
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FastVerify Pro server listening on http://localhost:${PORT}`);
  });
}

startServer();
