// Association class HubItemAvailability (Hub -- MenuItem).
// "Sold out at one hub" is this flag, not a MenuItem state.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
class HubItemAvailability {
  constructor({ hubId, itemId, isAvailable = true, updatedAt = null, hubName = null }) {
    this.hubId = hubId;
    this.itemId = itemId;
    this.isAvailable = Boolean(isAvailable);
    this.updatedAt = updatedAt;
    this.hubName = hubName;
  }

  setAvailable(flag) {
    this.isAvailable = Boolean(flag);
  }
}

module.exports = HubItemAvailability;
