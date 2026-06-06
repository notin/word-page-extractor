import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';

const NAMESPACES = {
    w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
};

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get('file') as File;

        if (!file) {
            return NextResponse.json(
                { error: 'No file provided' },
                { status: 400 }
            );
        }

        const arrayBuffer = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(arrayBuffer);

        const documentXml = await zip.file('word/document.xml')?.async('string');
        if (!documentXml) {
            return NextResponse.json(
                { error: 'Invalid Word document: missing document.xml' },
                { status: 400 }
            );
        }

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(documentXml, 'text/xml');

        const paragraphs = xmlDoc.getElementsByTagNameNS(NAMESPACES.w, 'p');
        const chapters: { id: number; name: string }[] = [];

        for (let i = 0; i < paragraphs.length; i++) {
            const p = paragraphs[i];
            let text = '';
            const texts = p.getElementsByTagNameNS(NAMESPACES.w, 't');
            for (let j = 0; j < texts.length; j++) {
                text += texts[j].textContent;
            }

            if (text.includes('Chapter:')) {
                chapters.push({ id: i, name: text.trim() });
            }
        }

        return NextResponse.json({ chapters });
    } catch (error) {
        console.error('Scan error:', error);
        return NextResponse.json(
            {
                error: 'Failed to scan chapters',
                details: error instanceof Error ? error.message : 'Unknown error',
            },
            { status: 500 }
        );
    }
}
