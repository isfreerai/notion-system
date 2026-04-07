const NOTION_API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2022-06-28';
const DATABASE_ID = '33b780b182bb807383c8fbe5db4c126c';

function notionHeaders() {
  return {
    Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
    'Content-Type': 'application/json',
    'Notion-Version': NOTION_VERSION,
  };
}

async function notionFetch(path, options = {}) {
  const response = await fetch(`${NOTION_API_BASE}${path}`, {
    ...options,
    headers: {
      ...notionHeaders(),
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = data.message || 'Notion API request failed';
    throw new Error(message);
  }

  return data;
}

async function findPageByBookName(bookName) {
  const data = await notionFetch(`/databases/${DATABASE_ID}/query`, {
    method: 'POST',
    body: JSON.stringify({
      filter: {
        property: '書名',
        title: {
          equals: bookName,
        },
      },
      page_size: 1,
    }),
  });

  return data.results?.[0] || null;
}

async function createPage(bookName) {
  const data = await notionFetch('/pages', {
    method: 'POST',
    body: JSON.stringify({
      parent: {
        database_id: DATABASE_ID,
      },
      properties: {
        書名: {
          title: [
            {
              text: {
                content: bookName,
              },
            },
          ],
        },
      },
    }),
  });

  return data;
}

async function appendParagraphBlock(pageId, content) {
  await notionFetch(`/blocks/${pageId}/children`, {
    method: 'PATCH',
    body: JSON.stringify({
      children: [
        {
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: [
              {
                type: 'text',
                text: {
                  content,
                },
              },
            ],
          },
        },
      ],
    }),
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
    });
  }

  if (!process.env.NOTION_TOKEN) {
    return res.status(500).json({
      success: false,
      error: 'Missing NOTION_TOKEN',
    });
  }

  const { book_name: bookName, content } = req.body || {};

  if (typeof bookName !== 'string' || !bookName.trim()) {
    return res.status(400).json({
      success: false,
      error: 'book_name is required',
    });
  }

  if (typeof content !== 'string' || !content.trim()) {
    return res.status(400).json({
      success: false,
      error: 'content is required',
    });
  }

  try {
    let page = await findPageByBookName(bookName.trim());

    if (!page) {
      page = await createPage(bookName.trim());
    }

    await appendParagraphBlock(page.id, content.trim());

    return res.status(200).json({
      success: true,
      page_id: page.id,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error',
    });
  }
};
