// MenuManagementView (package management.view): the screens and form posts of UC-14.
// Each handler calls exactly one MenuController operation, then shows the result.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const express = require('express');
const DomainError = require('../domain/DomainError');
const menuController = require('../application/management/MenuController');
const { statusOf, idParam } = require('./http');

const router = express.Router();

const DONE_MESSAGES = {
  added: (name) => `"${name}" was saved as a Draft. Publish it when it is ready to sell.`,
  published: (name, hubs) => `"${name}" is now Active at ${hubs}.`,
  updated: (name) => `"${name}" was updated. A new price applies to new orders only.`,
  archived: (name) => `"${name}" was archived. It is hidden from customers; past orders still show it.`,
  restored: (name) => `"${name}" was restored and is back on the menu.`,
  discarded: (name) => `"${name}" was discarded.`,
};

function brandUrl(brandId, done, item) {
  const query = new URLSearchParams({ done, item: item.itemId ?? '', name: item.name });
  return `/admin/menu/brands/${brandId}?${query}`;
}

function successMessage(query, brand) {
  const make = DONE_MESSAGES[query.done];
  if (!make) return null;
  const item = brand.items.find((i) => String(i.itemId) === String(query.item));
  const name = item ? item.name : String(query.name || 'The item');
  const hubs = item ? item.availability.map((a) => a.hubName).join(', ') : 'its hubs';
  return make(name, hubs);
}

async function showBrand(res, brandId, { status = 200, error = null, message = null, form = {} } = {}) {
  const brand = await menuController.selectBrand(brandId);
  res.status(status).render('management/brand', { title: brand.name, brand, error, message, form });
}

// When an item action fails, show the error on the item's brand page if we can,
// otherwise on the plain error page.
async function showItemError(res, itemId, err) {
  if (!(err instanceof DomainError)) throw err;
  try {
    const item = await menuController.getMenuItem(itemId);
    return await showBrand(res, item.brandId, { status: statusOf(err), error: err.message });
  } catch {
    return res.status(statusOf(err)).render('shared/error', { title: 'Not allowed', message: err.message });
  }
}

// showBrands
router.get('/', async (req, res) => {
  const brands = await menuController.openMenuManagement();
  res.render('management/brands', { title: 'Menu management', brands });
});

// showMenu(brand)
router.get('/brands/:brandId', async (req, res) => {
  const brandId = idParam(req.params.brandId, 'brand');
  const brand = await menuController.selectBrand(brandId);
  res.render('management/brand', {
    title: brand.name, brand, error: null, message: successMessage(req.query, brand), form: {},
  });
});

router.post('/brands/:brandId/items', async (req, res) => {
  const brandId = idParam(req.params.brandId, 'brand');
  const { name, description, price } = req.body;
  try {
    const itemId = await menuController.addMenuItem(brandId, name, description, price);
    res.redirect(303, brandUrl(brandId, 'added', { itemId, name: String(name).trim() }));
  } catch (err) {
    if (!(err instanceof DomainError)) throw err;
    if (err.kind === 'notFound') {
      return res.status(404).render('shared/error', { title: 'Not found', message: err.message });
    }
    await showBrand(res, brandId, { status: statusOf(err), error: err.message, form: { name, description, price } });
  }
});

router.get('/items/:itemId/edit', async (req, res) => {
  const item = await menuController.getMenuItem(idParam(req.params.itemId, 'menu item'));
  const brand = await menuController.selectBrand(item.brandId);
  res.render('management/edit-item', { title: `Edit ${item.name}`, item, brand, error: null, form: item });
});

router.post('/items/:itemId/update', async (req, res) => {
  const itemId = idParam(req.params.itemId, 'menu item');
  const { name, description, price } = req.body;
  try {
    const item = await menuController.updateMenuItem(itemId, name, description, price);
    res.redirect(303, brandUrl(item.brandId, 'updated', item));
  } catch (err) {
    if (!(err instanceof DomainError) || err.kind === 'notFound') return showItemError(res, itemId, err);
    const item = await menuController.getMenuItem(itemId);
    const brand = await menuController.selectBrand(item.brandId).catch(() => null);
    if (!brand) return showItemError(res, itemId, err);
    res.status(statusOf(err)).render('management/edit-item', {
      title: `Edit ${item.name}`, item, brand, error: err.message, form: { name, description, price },
    });
  }
});

// publish, archive, restore and discard all have the same shape
const actions = {
  publish: async (id) => (await menuController.publishMenuItem(id)).item,
  archive: (id) => menuController.archiveMenuItem(id),
  restore: (id) => menuController.restoreMenuItem(id),
  discard: (id) => menuController.discardMenuItem(id),
};
const pastTense = { publish: 'published', archive: 'archived', restore: 'restored', discard: 'discarded' };

for (const [action, run] of Object.entries(actions)) {
  router.post(`/items/:itemId/${action}`, async (req, res) => {
    const itemId = idParam(req.params.itemId, 'menu item');
    try {
      const item = await run(itemId);
      const shown = action === 'discard' ? { itemId: '', name: item.name } : item;
      res.redirect(303, brandUrl(item.brandId, pastTense[action], shown));
    } catch (err) {
      await showItemError(res, itemId, err);
    }
  });
}

module.exports = router;
