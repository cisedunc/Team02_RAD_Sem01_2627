// Domain class Hub (domain model 2.1.7, package domain.hubs_menus).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
class Hub {
  constructor({ hubId, name, district = null, status }) {
    this.hubId = hubId;
    this.name = name;
    this.district = district;
    this.status = status; // 'Active' | 'Inactive'
  }

  isActive() {
    return this.status === 'Active';
  }
}

module.exports = Hub;
