(function () {
  var authForm = document.getElementById("auth-form");
  if (!authForm) {
    return;
  }

  var authTitle = document.getElementById("auth-title");
  var authDescription = document.getElementById("auth-description");
  var authStatus = document.getElementById("auth-status");
  var playArenaButtons = document.querySelectorAll("[data-play-arena]");
  var homeArenaSwitchButtons = document.querySelectorAll("[data-home-arena-switch]");
  var homeArenaTitle = document.getElementById("home-arena-title");
  var homeArenaDescription = document.getElementById("home-arena-description");
  var activeHomeArena = (function () {
    try {
      var declared = document.body && document.body.dataset ? document.body.dataset.pageArena : "";
      if (declared === "pokemon" || declared === "comic") return declared;
      var requested = new URLSearchParams(window.location.search).get("arena");
      if (requested === "pokemon" || requested === "comic") return requested;
      return localStorage.getItem("comicArenaMode") === "pokemon" ? "pokemon" : "comic";
    } catch (error) {
      return "comic";
    }
  }());
  var authForm = document.getElementById("auth-form");
  var authSubmit = document.getElementById("auth-submit");
  var authToggle = document.getElementById("auth-toggle");
  var viewProfileButton = document.getElementById("view-profile-button");
  var changeAvatarButton = document.getElementById("change-avatar-button");
  var clanPanelButton = document.getElementById("clan-panel-button");
  var changeBackgroundsButton = document.getElementById("change-backgrounds-button");
  var resetAccountButton = document.getElementById("reset-account-button");
  var gen2StarterReopenButton = document.getElementById("gen2-starter-reopen");
  var gen2StarterOverlay = document.getElementById("gen2-starter-overlay");
  var gen2StarterCloseButton = document.getElementById("gen2-starter-close");
  var gen2StarterCaseView = document.getElementById("gen2-starter-case-view");
  var gen2StarterConfirmView = document.getElementById("gen2-starter-confirm-view");
  var gen2StarterBallButtons = document.querySelectorAll(".gen2-ball-button[data-starter-id]");
  var gen2StarterYesButton = document.getElementById("gen2-starter-yes");
  var gen2StarterNoButton = document.getElementById("gen2-starter-no");
  var gen2RevealRender = document.getElementById("gen2-reveal-render");
  var gen2RevealName = document.getElementById("gen2-reveal-name");
  var gen2ConfirmCopy = document.getElementById("gen2-confirm-copy");
  var gen2ConfirmStatus = document.getElementById("gen2-confirm-status");
  var selectedGen2StarterId = "";
  var adminPanelSection = document.getElementById("admin-panel-section");
  var releaseGroups = {
    comic: {
      faces: [
        document.getElementById("release-face-1"),
        document.getElementById("release-face-2"),
        document.getElementById("release-face-3")
      ],
      links: [
        document.getElementById("release-link-1"),
        document.getElementById("release-link-2"),
        document.getElementById("release-link-3")
      ],
      labels: [
        document.getElementById("release-label-1"),
        document.getElementById("release-label-2"),
        document.getElementById("release-label-3")
      ]
    },
    pokemon: {
      faces: [
        document.getElementById("pokemon-release-face-1"),
        document.getElementById("pokemon-release-face-2"),
        document.getElementById("pokemon-release-face-3")
      ],
      links: [
        document.getElementById("pokemon-release-link-1"),
        document.getElementById("pokemon-release-link-2"),
        document.getElementById("pokemon-release-link-3")
      ],
      labels: [
        document.getElementById("pokemon-release-label-1"),
        document.getElementById("pokemon-release-label-2"),
        document.getElementById("pokemon-release-label-3")
      ]
    }
  };
  var guestAuthView = document.getElementById("guest-auth-view");
  var accountPanel = document.getElementById("account-panel");
  var accountUsername = document.getElementById("account-username");
  var accountStatus = document.getElementById("account-status");
  var logoutButton = document.getElementById("logout-button");
  var usernameInput = authForm ? authForm.elements.username : null;
  var passwordInput = authForm ? authForm.elements.password : null;
  var confirmPasswordInput = authForm ? authForm.elements.confirmPassword : null;
  var emailInput = authForm ? authForm.elements.email : null;
  var isRegisterMode = false;
  var profileAvatarImage = document.getElementById("profile-avatar-image");
  var profileUsername = document.getElementById("profile-username");
  var profileSiteRank = document.getElementById("profile-site-rank");
  var profilePosts = document.getElementById("profile-posts");
  var profileRegisteredOn = document.getElementById("profile-registered-on");
  var profileClanName = document.getElementById("profile-clan-name");
  var profileClanAbbreviation = document.getElementById("profile-clan-abbreviation");
  var profileClanRank = document.getElementById("profile-clan-rank");
  var profileClanJoinedOn = document.getElementById("profile-clan-joined-on");
  var profileClanBadge = document.getElementById("profile-clan-badge");
  var profileLevel = document.getElementById("profile-level");
  var profileLevelMeter = document.querySelector(".level-meter");
  var profileRank = document.getElementById("profile-rank");
  var profileExperiencePoints = document.getElementById("profile-experience-points");
  var profileLadderRank = document.getElementById("profile-ladder-rank");
  var profileWins = document.getElementById("profile-wins");
  var profileLosses = document.getElementById("profile-losses");
  var profileWinPercentage = document.getElementById("profile-win-percentage");
  var profileStreak = document.getElementById("profile-streak");
  var profileHighestStreak = document.getElementById("profile-highest-streak");
  var profileHighestLevel = document.getElementById("profile-highest-level");
  var profileFamePoints = document.getElementById("profile-fame-points");
  var profileLadderGamesLast24 = document.getElementById("profile-ladder-games-last-24");
  var profileLadderGamesList = document.getElementById("profile-ladder-games-list");
  var profileStatus = document.getElementById("profile-status");
  var profileCurrentActivity = document.getElementById("profile-current-activity");
  var profileCurrentPage = document.getElementById("profile-current-page");
  var profileQuickGamesList = document.getElementById("profile-quick-games-list");
  var profileQuickGamesEmpty = document.getElementById("profile-quick-games-empty");
  var profilePrivateGamesList = document.getElementById("profile-private-games-list");
  var profilePrivateGamesEmpty = document.getElementById("profile-private-games-empty");
  var pokemonProfileLevel = document.getElementById("pokemon-profile-level");
  var pokemonProfileLevelMeter = document.getElementById("pokemon-profile-level-meter");
  var pokemonProfileRank = document.getElementById("pokemon-profile-rank");
  var pokemonProfileExperiencePoints = document.getElementById("pokemon-profile-experience-points");
  var pokemonProfileLadderRank = document.getElementById("pokemon-profile-ladder-rank");
  var pokemonProfileWins = document.getElementById("pokemon-profile-wins");
  var pokemonProfileLosses = document.getElementById("pokemon-profile-losses");
  var pokemonProfileWinPercentage = document.getElementById("pokemon-profile-win-percentage");
  var pokemonProfileStreak = document.getElementById("pokemon-profile-streak");
  var pokemonProfileHighestStreak = document.getElementById("pokemon-profile-highest-streak");
  var pokemonProfileHighestLevel = document.getElementById("pokemon-profile-highest-level");
  var pokemonProfileFamePoints = document.getElementById("pokemon-profile-fame-points");
  var pokemonProfileLadderGamesList = document.getElementById("pokemon-profile-ladder-games-list");
  var clanProfileAvatarImage = document.getElementById("clan-profile-avatar-image");
  var clanProfileName = document.getElementById("clan-profile-name");
  var clanProfileAbbreviation = document.getElementById("clan-profile-abbreviation");
  var clanProfileCreator = document.getElementById("clan-profile-creator");
  var clanProfileRegisteredOn = document.getElementById("clan-profile-registered-on");
  var clanProfileBiography = document.getElementById("clan-profile-biography");
  var clanProfileLevel = document.getElementById("clan-profile-level");
  var clanProfileLevelFill = document.getElementById("clan-profile-level-fill");
  var clanProfileExperiencePoints = document.getElementById("clan-profile-experience-points");
  var clanProfileClanExperiencePoints = document.getElementById("clan-profile-clan-experience-points");
  var clanProfileLadderRank = document.getElementById("clan-profile-ladder-rank");
  var clanProfileWins = document.getElementById("clan-profile-wins");
  var clanProfileLosses = document.getElementById("clan-profile-losses");
  var clanProfileWinPercentage = document.getElementById("clan-profile-win-percentage");
  var clanProfileMemberList = document.getElementById("clan-profile-member-list");
  var clanProfileStatus = document.getElementById("clan-profile-status");
  var changeAvatarForm = document.getElementById("change-avatar-form");
  var changeAvatarCurrentImage = document.getElementById("change-avatar-current-image");
  var changeAvatarFileInput = document.getElementById("change-avatar-file");
  var changeAvatarUrlInput = document.getElementById("change-avatar-url");
  var comicAvatarCurrentImage = document.getElementById("comic-avatar-current-image");
  var pokemonAvatarCurrentImage = document.getElementById("pokemon-avatar-current-image");
  var comicAvatarFileInput = document.getElementById("comic-avatar-file");
  var pokemonAvatarFileInput = document.getElementById("pokemon-avatar-file");
  var comicAvatarUrlInput = document.getElementById("comic-avatar-url");
  var pokemonAvatarUrlInput = document.getElementById("pokemon-avatar-url");
  var changeAvatarSubmit = document.getElementById("change-avatar-submit");
  var changeAvatarStatus = document.getElementById("change-avatar-status");
  var resetAccountTrigger = document.getElementById("reset-account-trigger");
  var resetAccountConfirm = document.getElementById("reset-account-confirm");
  var resetAccountConfirmButton = document.getElementById("reset-account-confirm-button");
  var resetAccountCancelButton = document.getElementById("reset-account-cancel-button");
  var resetAccountStatus = document.getElementById("reset-account-status");
  var clanRegisterOpen = document.getElementById("clan-register-open");
  var clanRegisterOverlay = document.getElementById("clan-register-overlay");
  var clanRegisterCreator = document.getElementById("clan-register-creator");
  var clanRegisterDate = document.getElementById("clan-register-date");
  var clanRegisterNameInput = document.getElementById("clan-register-name");
  var clanRegisterAbbreviationInput = document.getElementById("clan-register-abbreviation");
  var clanRegisterBioInput = document.getElementById("clan-register-bio");
  var clanRegisterCancel = document.getElementById("clan-register-cancel");
  var clanRegisterConfirm = document.getElementById("clan-register-confirm");
  var clanRegisterStatus = document.getElementById("clan-register-status");
  var clanPanelAvatar = document.getElementById("clan-panel-avatar");
  var clanPanelName = document.getElementById("clan-panel-name");
  var clanPanelRank = document.getElementById("clan-panel-rank");
  var clanRecruitmentCard = document.getElementById("clan-recruitment-card");
  var clanRecruitmentOpen = document.getElementById("clan-recruitment-open");
  var clanInfoOpen = document.getElementById("clan-info-open");
  var clanStylesCard = document.getElementById("clan-styles-card");
  var clanManagementCard = document.getElementById("clan-management-card");
  var clanManagementOpen = document.getElementById("clan-management-open");
  var clanAvatarCard = document.getElementById("clan-avatar-card");
  var clanAvatarOpen = document.getElementById("clan-avatar-open");
  var clanInvitationsCard = document.getElementById("clan-invitations-card");
  var clanInvitationsOpen = document.getElementById("clan-invitations-open");
  var clanRegisterCard = document.getElementById("clan-register-card");
  var leaveClanCard = document.getElementById("leave-clan-card");
  var leaveClanOpen = document.getElementById("leave-clan-open");
  var leaveClanOverlay = document.getElementById("leave-clan-overlay");
  var leaveClanCancel = document.getElementById("leave-clan-cancel");
  var leaveClanConfirm = document.getElementById("leave-clan-confirm");
  var leaveClanStatus = document.getElementById("leave-clan-status");
  var clanRecruitmentOverlay = document.getElementById("clan-recruitment-overlay");
  var clanRecruitmentUsernameInput = document.getElementById("clan-recruitment-username");
  var clanRecruitmentInviteButton = document.getElementById("clan-recruitment-invite");
  var clanRecruitmentRetractButton = document.getElementById("clan-recruitment-retract");
  var clanRecruitmentCloseButton = document.getElementById("clan-recruitment-close");
  var clanRecruitmentStatus = document.getElementById("clan-recruitment-status");
  var clanRecruitmentList = document.getElementById("clan-recruitment-list");
  var clanInfoOverlay = document.getElementById("clan-info-overlay");
  var clanInfoNameInput = document.getElementById("clan-info-name");
  var clanInfoAbbreviationInput = document.getElementById("clan-info-abbreviation");
  var clanInfoBioInput = document.getElementById("clan-info-bio");
  var clanInfoCancel = document.getElementById("clan-info-cancel");
  var clanInfoSave = document.getElementById("clan-info-save");
  var clanInfoStatus = document.getElementById("clan-info-status");
  var clanAvatarOverlay = document.getElementById("clan-avatar-overlay");
  var clanAvatarCurrentImage = document.getElementById("clan-avatar-current-image");
  var clanAvatarUrlInput = document.getElementById("clan-avatar-url");
  var clanAvatarCancel = document.getElementById("clan-avatar-cancel");
  var clanAvatarSave = document.getElementById("clan-avatar-save");
  var clanAvatarStatus = document.getElementById("clan-avatar-status");
  var clanInvitationsOverlay = document.getElementById("clan-invitations-overlay");
  var clanInvitationsList = document.getElementById("clan-invitations-list");
  var clanInvitationsClose = document.getElementById("clan-invitations-close");
  var clanInvitationsStatus = document.getElementById("clan-invitations-status");
  var clanManagementOverlay = document.getElementById("clan-management-overlay");
  var clanRankTierSelect = document.getElementById("clan-rank-tier-select");
  var clanRankCustomNameInput = document.getElementById("clan-rank-custom-name");
  var clanRankExistingSelect = document.getElementById("clan-rank-existing-select");
  var clanRankCustomSave = document.getElementById("clan-rank-custom-save");
  var clanRankCustomDelete = document.getElementById("clan-rank-custom-delete");
  var clanManagementCancel = document.getElementById("clan-management-cancel");
  var clanManagementStatus = document.getElementById("clan-management-status");
  var clanMemberSelect = document.getElementById("clan-member-select");
  var clanMemberRankSelect = document.getElementById("clan-member-rank-select");
  var clanMemberRankAssign = document.getElementById("clan-member-rank-assign");
  var clanMemberList = document.getElementById("clan-member-list");
  var changeBackgroundsForm = document.getElementById("change-backgrounds-form");
  var selectionBackgroundUrlInput = document.getElementById("selection-background-url");
  var ingameBackgroundUrlInput = document.getElementById("ingame-background-url");
  var changeBackgroundsSubmit = document.getElementById("change-backgrounds-submit");
  var changeBackgroundsStatus = document.getElementById("change-backgrounds-status");
  var profileSearchForm = document.getElementById("profile-search-form");
  var profileSearchInput = document.getElementById("profile-search-input");
  var profileSearchStatus = document.getElementById("profile-search-status");
  var defaultProfileAvatar = "/assets/images/external-mirror/i.postimg.cc/971bcdc8d3154d6d16a9.png";
  var sidebarTopPlayerLevels = document.getElementById("sidebar-top-player-levels");
  var sidebarTopClanLevels = document.getElementById("sidebar-top-clan-levels");
  var sidebarTopCurrentStreaks = document.getElementById("sidebar-top-current-streaks");
  var sidebarTopWins = document.getElementById("sidebar-top-wins");
  var sidebarTopHighestStreaks = document.getElementById("sidebar-top-highest-streaks");
  var pokemonSidebarTopPlayerLevels = document.getElementById("pokemon-sidebar-top-player-levels");
  var pokemonSidebarTopCurrentStreaks = document.getElementById("pokemon-sidebar-top-current-streaks");
  var pokemonSidebarTopWins = document.getElementById("pokemon-sidebar-top-wins");
  var pokemonSidebarTopHighestStreaks = document.getElementById("pokemon-sidebar-top-highest-streaks");
  var winratesGrid = document.getElementById("winrates-grid");
  var winratesStatus = document.getElementById("winrates-status");
  var resetWinratesButton = document.getElementById("reset-winrates-button");
  var playerAccountsList = document.getElementById("player-accounts-list");
  var playerAccountsStatus = document.getElementById("player-accounts-status");
  var playerAccountsSearch = document.getElementById("player-accounts-search");
  var playerAccountOverlay = document.getElementById("player-account-overlay");
  var playerAccountUsername = document.getElementById("player-account-username");
  var playerAccountRole = document.getElementById("player-account-role");
  var playerAccountFfTester = document.getElementById("player-account-ff-tester");
  var playerAccountLadderRatio = document.getElementById("player-account-ladder-ratio");
  var playerAccountEditor = document.getElementById("player-account-editor");
  var playerAccountSave = document.getElementById("player-account-save");
  var playerAccountClose = document.getElementById("player-account-close");
  var playerAccountStatus = document.getElementById("player-account-status");
  var selectedAdminAccountUsername = "";
  var adminUserEntries = [];
  var characterEditorGrid = document.getElementById("character-editor-grid");
  var characterEditorStatus = document.getElementById("character-editor-status");
  var characterEditorSearch = document.getElementById("character-editor-search");
  var characterEditorOverlay = document.getElementById("character-editor-overlay");
  var characterEditorFace = document.getElementById("character-editor-face");
  var characterEditorName = document.getElementById("character-editor-name");
  var characterEditorId = document.getElementById("character-editor-id");
  var characterEditorRole = document.getElementById("character-editor-role");
  var characterEditorJson = document.getElementById("character-editor-json");
  var characterEditorSave = document.getElementById("character-editor-save");
  var characterEditorExport = document.getElementById("character-editor-export");
  var characterEditorSyncGithub = document.getElementById("character-editor-sync-github");
  var characterEditorClose = document.getElementById("character-editor-close");
  var characterEditorModalStatus = document.getElementById("character-editor-modal-status");
  var selectedAdminCharacterId = "";
  var adminCharacterEntries = [];
  var newsFeed = document.getElementById("news-feed");
  var newsStatus = document.getElementById("news-status");
  var newsFeedContent = document.getElementById("news-feed-content");
  var newsPrevButton = document.getElementById("news-prev-button");
  var newsNextButton = document.getElementById("news-next-button");
  var newsFeedCounter = document.getElementById("news-feed-counter");
  var newsAdminForm = document.getElementById("news-admin-form");
  var newsPostIdInput = document.getElementById("news-post-id");
  var newsTitleInput = document.getElementById("news-title");
  var newsContentInput = document.getElementById("news-content");
  var newsChangesInput = document.getElementById("news-changes");
  var newsArenaInput = document.getElementById("news-arena");
  var newsAdminStatus = document.getElementById("news-admin-status");
  var newsSaveButton = document.getElementById("news-save-button");
  var newsResetButton = document.getElementById("news-reset-button");
  var newsPostList = document.getElementById("news-post-list");
  var newsPostListStatus = document.getElementById("news-post-list-status");
  var latestReleasesForm = document.getElementById("latest-releases-form");
  var latestReleasesArenaButtons = {
    comic: document.getElementById("latest-releases-arena-comic"),
    pokemon: document.getElementById("latest-releases-arena-pokemon")
  };
  var latestReleasesArenaTitle = document.getElementById("latest-releases-arena-title");
  var latestReleaseSelects = [
    document.getElementById("latest-release-1"),
    document.getElementById("latest-release-2"),
    document.getElementById("latest-release-3")
  ];
  var latestReleasesStatus = document.getElementById("latest-releases-status");
  var latestReleasesSaveButton = document.getElementById("latest-releases-save-button");
  var latestReleasesResetButton = document.getElementById("latest-releases-reset-button");
  var maintenanceModeStatus = document.getElementById("maintenance-mode-status");
  var maintenanceModeToggleButton = document.getElementById("maintenance-mode-toggle-button");
  var adminNewsPosts = [];
  var characterCatalog = [];
  var adminLatestReleases = [];
  var activeLatestReleasesArena = "comic";
  var maintenanceModeEnabled = false;
  var publicNewsPosts = [];
  var currentNewsPostIndex = 0;
  var NEWS_PER_PAGE = 3;
  var sidebarLeaderboardsByArena = { comic: null, pokemon: null };
  var profileLookupStorageKey = "comicProfileLookupUser";
  var requestedProfileUsername = (function () {
    try {
      var queryValue = new URLSearchParams(window.location.search).get("user") || "";
      if (queryValue) {
        return queryValue;
      }
      var storedValue = sessionStorage.getItem(profileLookupStorageKey) || "";
      if (storedValue) {
        sessionStorage.removeItem(profileLookupStorageKey);
      }
      return storedValue;
    } catch (error) {
      return "";
    }
  }());
  var requestedClanName = (function () {
    try {
      return new URLSearchParams(window.location.search).get("clan") || "";
    } catch (error) {
      return "";
    }
  }());
  var currentSessionUser = null;
  var clanInvitationSeenStorageKey = "comicClanInvitationsSeen";
  var clanPanelNotification = null;
  var defaultClanRankLabels = {
    clanLeader: "Clan Leader",
    leader: "Leader",
    captain: "Captain",
    lieutenant: "Lieutenant",
    member: "Member",
    trial: "Trial"
  };

  function setText(node, value) {
    if (node) {
      node.textContent = value;
    }
  }

  function renderActiveHomeLeaderboards() {
    var boards = sidebarLeaderboardsByArena[activeHomeArena] || {};
    renderSidebarBarList(sidebarTopPlayerLevels, boards.topPlayerLevels, "username", 50);
    if (activeHomeArena === "comic") {
      renderSidebarBarList(sidebarTopClanLevels, boards.topClanLevels, "clanName", 50);
    }
    renderSidebarStatList(sidebarTopCurrentStreaks, boards.topCurrentStreaks, formatSignedListNumber, "streak");
    renderSidebarStatList(sidebarTopWins, boards.topWins, formatListNumber, "wins");
    renderSidebarStatList(sidebarTopHighestStreaks, boards.topHighestStreaks, formatSignedListNumber, "streak");
  }

  function setActiveHomeArena(arena, updateUrl) {
    activeHomeArena = arena === "pokemon" ? "pokemon" : "comic";
    document.body.classList.toggle("home-arena-pokemon", activeHomeArena === "pokemon");
    document.body.classList.toggle("home-arena-comic", activeHomeArena === "comic");
    document.body.classList.add("home-arena-ready");
    document.title = activeHomeArena === "pokemon" ? "Pokemon Arena Home" : "Comic-Arena Home";
    setText(homeArenaTitle, activeHomeArena === "pokemon"
      ? "Pokémon Arena: build your team and become the champion."
      : "Comic Arena: choose your team and control the turn.");
    setText(homeArenaDescription, activeHomeArena === "pokemon"
      ? "Pokémon Arena is a separate tactical battler with its own roster, missions, skins, progression, and ladder."
      : "Comic Arena is a fast tactical battler built around heroes, villains, team reads, cooldown pressure, and ladder climbs.");
    homeArenaSwitchButtons.forEach(function (button) {
      var selected = button.getAttribute("data-home-arena-switch") === activeHomeArena;
      button.classList.toggle("active", selected);
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });
    try {
      localStorage.setItem("comicArenaMode", activeHomeArena);
      if (updateUrl) {
        var url = new URL(window.location.href);
        url.searchParams.set("arena", activeHomeArena);
        // /pokemon always serves data-page-arena="pokemon" regardless of the
        // query string (see server.js's POKEMON_HOME_HTML), and that
        // attribute wins over ?arena= on the next load (activeHomeArena
        // above, resolveArena in arena-navigation.js). Leaving the URL on
        // /pokemon after switching to Comic here would mean a refresh snaps
        // straight back to Pokemon despite the address bar saying
        // ?arena=comic, so drop the alias when switching away from it.
        var currentPathSegment = (url.pathname.split("/").pop() || "").toLowerCase();
        var isPokemonAlias = currentPathSegment === "pokemon" || currentPathSegment === "pokemon.html";
        var nextPath = isPokemonAlias && activeHomeArena !== "pokemon" ? "/" : url.pathname;
        window.history.replaceState({}, "", nextPath + url.search + url.hash);
      }
    } catch (error) {}
    renderActiveHomeLeaderboards();
    if (updateUrl && newsFeed) {
      currentNewsPostIndex = 0;
      loadPublicNews();
    }
  }

  function ensureClanPanelNotification() {
    if (!clanPanelButton) {
      return null;
    }
    if (clanPanelNotification) {
      return clanPanelNotification;
    }
    var badge = document.createElement("span");
    badge.setAttribute("aria-hidden", "true");
    badge.style.width = "8px";
    badge.style.height = "8px";
    badge.style.borderRadius = "999px";
    badge.style.background = "#ff8c1a";
    badge.style.boxShadow = "0 0 0 2px rgba(255, 140, 26, 0.18)";
    badge.style.marginLeft = "auto";
    badge.style.flex = "0 0 auto";
    badge.style.display = "none";
    clanPanelButton.appendChild(badge);
    clanPanelNotification = badge;
    return clanPanelNotification;
  }

  function getClanInvitationSignature(user) {
    var invitations = user && user.profile && Array.isArray(user.profile.clanInvitations)
      ? user.profile.clanInvitations
      : [];
    return invitations
      .map(function (entry) {
        var clanName = entry && entry.clanName ? String(entry.clanName) : "";
        var invitedBy = entry && entry.invitedBy ? String(entry.invitedBy) : "";
        var invitedAt = entry && entry.invitedAt ? String(entry.invitedAt) : "";
        return clanName + "|" + invitedBy + "|" + invitedAt;
      })
      .join("||");
  }

  function markClanInvitationsViewed(user) {
    try {
      localStorage.setItem(clanInvitationSeenStorageKey, getClanInvitationSignature(user));
    } catch (error) {}
    updateClanPanelNotification(user);
  }

  function updateClanPanelNotification(user) {
    var badge = ensureClanPanelNotification();
    if (!badge) {
      return;
    }
    var invitations = user && user.profile && Array.isArray(user.profile.clanInvitations)
      ? user.profile.clanInvitations
      : [];
    if (!invitations.length) {
      badge.style.display = "none";
      return;
    }
    var seenSignature = "";
    try {
      seenSignature = localStorage.getItem(clanInvitationSeenStorageKey) || "";
    } catch (error) {}
    badge.style.display = seenSignature === getClanInvitationSignature(user) ? "none" : "inline-block";
  }

  function applyProfileClanBadge(clan) {
    if (!profileClanBadge) {
      return;
    }
    if (clan && clan.avatarUrl) {
      profileClanBadge.textContent = "";
      profileClanBadge.style.backgroundImage = 'url("' + clan.avatarUrl + '")';
      profileClanBadge.style.backgroundRepeat = "no-repeat";
      return;
    }
    profileClanBadge.style.backgroundImage = "";
    profileClanBadge.style.backgroundRepeat = "";
    profileClanBadge.textContent = clan && (clan.abbreviation || clan.name)
      ? String(clan.abbreviation || clan.name).toUpperCase()
      : "NO CLAN";
  }

  function setProfileSearchStatus(message, state) {
    if (!profileSearchStatus) {
      return;
    }
    profileSearchStatus.textContent = message || "";
    if (state) {
      profileSearchStatus.dataset.state = state;
      return;
    }
    delete profileSearchStatus.dataset.state;
  }

  function setChangeAvatarStatus(message, state) {
    if (!changeAvatarStatus) {
      return;
    }
    changeAvatarStatus.textContent = message || "";
    if (state) {
      changeAvatarStatus.dataset.state = state;
      return;
    }
    delete changeAvatarStatus.dataset.state;
  }

  function readImageFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      if (!file) {
        reject(new Error("Missing file."));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ""));
      };
      reader.onerror = function () {
        reject(new Error("Unable to read the selected image."));
      };
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise(function (resolve, reject) {
      if (!dataUrl) {
        reject(new Error("Missing image data."));
        return;
      }
      var image = new Image();
      image.onload = function () {
        resolve(image);
      };
      image.onerror = function () {
        reject(new Error("Unable to load the selected image."));
      };
      image.src = dataUrl;
    });
  }

  function resizeAvatarFileToDataUrl(file, size) {
    return readImageFileAsDataUrl(file)
      .then(function (dataUrl) {
        return loadImageFromDataUrl(dataUrl);
      })
      .then(function (image) {
        var canvas = document.createElement("canvas");
        var targetSize = Math.max(1, Number(size) || 75);
        var context = canvas.getContext("2d");
        if (!context) {
          throw new Error("Unable to resize the selected image.");
        }
        canvas.width = targetSize;
        canvas.height = targetSize;
        context.clearRect(0, 0, targetSize, targetSize);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(image, 0, 0, targetSize, targetSize);
        return canvas.toDataURL("image/png");
      });
  }

  function resolveAvatarSubmissionValue(fileInput, urlInput) {
    var selectedFile = fileInput && fileInput.files && fileInput.files.length > 0 ? fileInput.files[0] : null;
    if (selectedFile) {
      return resizeAvatarFileToDataUrl(selectedFile, 75);
    }
    return Promise.resolve(String(urlInput && urlInput.value ? urlInput.value : "").trim());
  }

  function wireAvatarPreview(fileInput, previewImage) {
    if (!fileInput || !previewImage) {
      return;
    }
    fileInput.addEventListener("change", async function () {
      var selectedFile = fileInput.files && fileInput.files.length > 0 ? fileInput.files[0] : null;
      if (!selectedFile) {
        return;
      }
      try {
        previewImage.src = await resizeAvatarFileToDataUrl(selectedFile, 75);
      } catch (error) {
        console.warn("Unable to preview avatar image.", error);
      }
    });
  }

  function setResetAccountStatus(message, state) {
    if (!resetAccountStatus) {
      return;
    }
    resetAccountStatus.textContent = message || "";
    if (state) {
      resetAccountStatus.dataset.state = state;
      return;
    }
    delete resetAccountStatus.dataset.state;
  }

  function setWinratesStatus(message, state) {
    if (!winratesStatus) {
      return;
    }
    winratesStatus.textContent = message || "";
    if (state) {
      winratesStatus.dataset.state = state;
      return;
    }
    delete winratesStatus.dataset.state;
  }

  function setPlayerAccountsStatus(message, state) {
    if (!playerAccountsStatus) {
      return;
    }
    playerAccountsStatus.textContent = message || "";
    if (state) {
      playerAccountsStatus.dataset.state = state;
      return;
    }
    delete playerAccountsStatus.dataset.state;
  }

  function setPlayerAccountStatus(message, state) {
    if (!playerAccountStatus) {
      return;
    }
    playerAccountStatus.textContent = message || "";
    if (state) {
      playerAccountStatus.dataset.state = state;
      return;
    }
    delete playerAccountStatus.dataset.state;
  }

  function setNewsStatus(message, state) {
    if (!newsStatus) {
      return;
    }
    newsStatus.textContent = message || "";
    if (state) {
      newsStatus.dataset.state = state;
      return;
    }
    delete newsStatus.dataset.state;
  }

  function setNewsAdminStatus(message, state) {
    if (!newsAdminStatus) {
      return;
    }
    newsAdminStatus.textContent = message || "";
    if (state) {
      newsAdminStatus.dataset.state = state;
      return;
    }
    delete newsAdminStatus.dataset.state;
  }

  function setNewsPostListStatus(message, state) {
    if (!newsPostListStatus) {
      return;
    }
    newsPostListStatus.textContent = message || "";
    if (state) {
      newsPostListStatus.dataset.state = state;
      return;
    }
    delete newsPostListStatus.dataset.state;
  }

  function setLatestReleasesStatus(message, state) {
    if (!latestReleasesStatus) {
      return;
    }
    latestReleasesStatus.textContent = message || "";
    if (state) {
      latestReleasesStatus.dataset.state = state;
      return;
    }
    delete latestReleasesStatus.dataset.state;
  }

  function setMaintenanceModeStatus(message, state) {
    if (!maintenanceModeStatus) {
      return;
    }
    maintenanceModeStatus.textContent = message || "";
    if (state) {
      maintenanceModeStatus.dataset.state = state;
      return;
    }
    delete maintenanceModeStatus.dataset.state;
  }

  function renderMaintenanceModeState() {
    if (maintenanceModeToggleButton) {
      maintenanceModeToggleButton.textContent = maintenanceModeEnabled
        ? "Disable Maintenance Mode"
        : "Enable Maintenance Mode";
    }
    setMaintenanceModeStatus(
      maintenanceModeEnabled ? "Maintenance mode is currently ON." : "Maintenance mode is currently OFF.",
      maintenanceModeEnabled ? "error" : "success"
    );
  }

  function splitNewsText(value) {
    return String(value || "")
      .split(/\r?\n/)
      .map(function (line) {
        return line.trim();
      });
  }

  function findCatalogCharacterByName(name) {
    var target = String(name || "").trim().toLowerCase();
    if (!target) {
      return null;
    }
    return characterCatalog.find(function (entry) {
      return entry && entry.name && String(entry.name).trim().toLowerCase() === target;
    }) || null;
  }

  function findCatalogCharacterById(characterId) {
    var target = String(characterId || "").trim().toLowerCase();
    if (!target) {
      return null;
    }
    return characterCatalog.find(function (entry) {
      return entry && entry.characterId && String(entry.characterId).trim().toLowerCase() === target;
    }) || null;
  }

  function getCatalogCharacterArena(character) {
    var explicitArena = character && character.arena ? String(character.arena).trim().toLowerCase() : "";
    if (explicitArena === "comic" || explicitArena === "pokemon") {
      return explicitArena;
    }
    var universe = character && character.universe ? String(character.universe).trim().toLowerCase() : "";
    return universe === "pokemon" ? "pokemon" : "comic";
  }

  function getLatestReleaseGroup(arena) {
    return releaseGroups[arena === "pokemon" ? "pokemon" : "comic"];
  }

  function findCatalogSkillByName(character, skillName) {
    var target = String(skillName || "").trim().toLowerCase();
    if (!character || !Array.isArray(character.skills) || !target) {
      return null;
    }
    return character.skills.find(function (entry) {
      return entry && entry.name && String(entry.name).trim().toLowerCase() === target;
    }) || null;
  }

  function parseNewsChanges(value) {
    return splitNewsText(value)
      .filter(function (line) {
        return !!line && line !== "---";
      })
      .map(function (line) {
        var parts = line.split("|").map(function (part) {
          return String(part || "").trim();
        });
        if (parts.length >= 4) {
          var type = parts[0].toLowerCase();
          // Several characters share a display name (e.g. Lance's own
          // "Dragonite" vs. the standalone Dragonite release) -- a plain
          // name lookup can't tell them apart. Let the admin type the
          // exact characterId in this column to disambiguate, falling
          // back to the old by-name match for the common case.
          var character = findCatalogCharacterById(parts[1]) || findCatalogCharacterByName(parts[1]);
          var skill = findCatalogSkillByName(character, parts[2]);
          return {
            text: parts.slice(3).join(" | "),
            changeType: type === "buff" || type === "nerf" || type === "new" ? type : "",
            characterId: character && character.characterId ? String(character.characterId) : "",
            characterName: character && character.name ? String(character.name) : parts[1],
            skillId: skill && skill.id ? String(skill.id) : "",
            skillName: skill && skill.name ? String(skill.name) : parts[2],
            facePicture: character && character.facePicture ? String(character.facePicture) : "",
            skillimage: skill && skill.skillimage ? String(skill.skillimage) : ""
          };
        }
        return {
          text: line,
          changeType: "",
          characterId: "",
          characterName: "",
          skillId: "",
          skillName: "",
          facePicture: "",
          skillimage: ""
        };
      });
  }

  function buildNewsBlocksFromText(value) {
    var blocks = [];
    var currentParagraph = [];
    splitNewsText(value).forEach(function (line) {
      if (!line) {
        if (currentParagraph.length) {
          blocks.push({
            type: "paragraph",
            text: currentParagraph.join(" ")
          });
          currentParagraph = [];
        }
        return;
      }
      if (line === "---") {
        if (currentParagraph.length) {
          blocks.push({
            type: "paragraph",
            text: currentParagraph.join(" ")
          });
          currentParagraph = [];
        }
        blocks.push({ type: "divider", text: "" });
        return;
      }
      currentParagraph.push(line);
    });
    if (currentParagraph.length) {
      blocks.push({
        type: "paragraph",
        text: currentParagraph.join(" ")
      });
    }
    return blocks;
  }

  function buildNewsParagraphsFromBlocks(blocks) {
    return (Array.isArray(blocks) ? blocks : [])
      .filter(function (block) {
        return block && block.type === "paragraph" && block.text;
      })
      .map(function (block) {
        return String(block.text);
      });
  }

  function buildNewsEditorText(blocks) {
    return (Array.isArray(blocks) ? blocks : [])
      .map(function (block) {
        if (block && block.type === "divider") {
          return "---";
        }
        return block && block.text ? String(block.text) : "";
      })
      .join("\n\n");
  }

  function renderNewsPost(post) {
    var article = document.createElement("section");
    article.className = "news-post";
    var newsPostArena = post && post.arena ? (post.arena === "pokemon" ? "pokemon" : "comic") : activeHomeArena;
    var newsRosterPage = newsPostArena === "pokemon"
      ? "pokemon-charactersandskills.html"
      : "charactersandskills.html";

    var title = document.createElement("h1");
    title.className = "mainsection-kicker";
    title.textContent = post && post.title ? String(post.title) : "Untitled Post";
    article.appendChild(title);

    var meta = document.createElement("p");
    meta.className = "mainsection-meta";
    meta.innerHTML = "&raquo; " + formatDateTime(post && post.updatedAt ? post.updatedAt : post && post.createdAt) + " by <span class=\"byline\"></span>";
    var byline = meta.querySelector(".byline");
    if (byline) {
      byline.textContent = post && post.author ? String(post.author) : "Unknown";
    }
    article.appendChild(meta);

    var body = document.createElement("div");
    body.className = "mainsection-body";
    var blocks = post && Array.isArray(post.blocks) && post.blocks.length
      ? post.blocks
      : (post && Array.isArray(post.paragraphs) ? post.paragraphs.map(function (text) {
        return { type: "paragraph", text: text };
      }) : []);

    (Array.isArray(blocks) ? blocks : []).forEach(function (block) {
      if (block && block.type === "divider") {
        var divider = document.createElement("hr");
        divider.className = "news-divider";
        body.appendChild(divider);
        return;
      }
      if (block && block.type === "image" && /^\/assets\/[^?#]+\.(png|jpe?g|webp|gif)$/i.test(String(block.src || ""))) {
        var figure = document.createElement("figure");
        figure.className = "news-image";
        var image = document.createElement("img");
        image.src = String(block.src);
        image.alt = String(block.alt || "");
        image.loading = "lazy";
        if (/^\/(?!\/)/.test(String(block.href || ""))) {
          var imageLink = document.createElement("a");
          imageLink.href = block.href;
          imageLink.appendChild(image);
          figure.appendChild(imageLink);
        } else figure.appendChild(image);
        body.appendChild(figure);
        return;
      }
      if (block && block.type === "link" && block.text && /^\/(?!\/)/.test(String(block.href || ""))) {
        var linkParagraph = document.createElement("p");
        linkParagraph.className = "news-link-row";
        var newsLink = document.createElement("a");
        newsLink.className = "news-link";
        newsLink.href = String(block.href);
        newsLink.textContent = String(block.text);
        linkParagraph.appendChild(newsLink);
        body.appendChild(linkParagraph);
        return;
      }
      if (block && block.text) {
        var paragraph = document.createElement("p");
        paragraph.textContent = String(block.text);
        body.appendChild(paragraph);
      }
    });

    var changes = post && Array.isArray(post.changes) ? post.changes : [];
    if (changes.length) {
      var autoDivider = document.createElement("hr");
      autoDivider.className = "news-divider";
      body.appendChild(autoDivider);

      var changesTitle = document.createElement("h3");
      changesTitle.className = "news-change-title";
      changesTitle.textContent = "Character and Skill Changes";
      body.appendChild(changesTitle);

      var changeList = document.createElement("div");
      changeList.className = "news-change-list";
      var groupedChanges = [];
      changes.forEach(function (entry) {
        var groupKey = entry && entry.groupKey
          ? "custom:" + String(entry.groupKey)
          : entry && entry.characterId
          ? "character:" + entry.characterId
          : entry && entry.characterName
            ? "name:" + String(entry.characterName).toLowerCase()
            : "misc:" + groupedChanges.length;
        var existingGroup = groupedChanges.find(function (group) {
          return group.key === groupKey;
        });
        if (existingGroup) {
          existingGroup.entries.push(entry);
          return;
        }
        groupedChanges.push({
          key: groupKey,
          facePicture: entry && entry.facePicture ? String(entry.facePicture) : "",
          characterName: entry && (entry.groupName || entry.characterName) ? String(entry.groupName || entry.characterName) : "",
          characterId: entry && entry.characterId ? String(entry.characterId) : "",
          collapsible: !!(entry && (entry.collapsible || (entry.groupName && /\sSkin$/i.test(String(entry.groupName))))),
          entries: [entry]
        });
      });

      groupedChanges.forEach(function (group) {
        var groupNode = document.createElement("div");
        groupNode.className = "news-change-group";

        if (group.facePicture) {
          var face = document.createElement("img");
          face.className = "news-change-character";
          face.src = group.facePicture;
          face.alt = group.characterName || "Character";
          groupNode.appendChild(face);
        } else {
          var spacer = document.createElement("div");
          groupNode.appendChild(spacer);
        }

        var groupCopy = document.createElement("div");
        groupCopy.className = "news-change-group-list";

        if (group.characterName) {
          var groupName = group.characterId
            ? document.createElement("a")
            : document.createElement("div");
          groupName.className = "news-change-character-name";
          groupName.textContent = group.characterName;
          if (group.characterId) {
            groupName.href = newsRosterPage + "?characterId=" + encodeURIComponent(group.characterId);
            groupName.title = "Open " + group.characterName + " character page";
          }
          groupCopy.appendChild(groupName);
        }

        var visibleEntries = group.collapsible
          ? group.entries.filter(function (entry) {
            return !(entry && entry.skillName && /\sPortrait$/i.test(String(entry.skillName)));
          })
          : group.entries;
        var entryContainer = groupCopy;

        if (group.collapsible && visibleEntries.length) {
          var toggleButton = document.createElement("button");
          toggleButton.type = "button";
          toggleButton.className = "news-change-toggle";
          toggleButton.textContent = "View " + visibleEntries.length + " skill images";
          toggleButton.setAttribute("aria-expanded", "false");

          var collapsibleEntries = document.createElement("div");
          collapsibleEntries.className = "news-change-collapsible";
          collapsibleEntries.hidden = true;
          toggleButton.addEventListener("click", function () {
            var willExpand = collapsibleEntries.hidden;
            collapsibleEntries.hidden = !willExpand;
            toggleButton.setAttribute("aria-expanded", willExpand ? "true" : "false");
            toggleButton.textContent = willExpand
              ? "Hide skill images"
              : "View " + visibleEntries.length + " skill images";
          });
          groupCopy.appendChild(toggleButton);
          groupCopy.appendChild(collapsibleEntries);
          entryContainer = collapsibleEntries;
        }

        visibleEntries.forEach(function (entry) {
          var item = document.createElement("div");
          item.className = "news-change-item";

          if (entry && entry.skillimage) {
            var artFrame = document.createElement("div");
            artFrame.className = "news-change-art-frame";
            var artImage = document.createElement("img");
            artImage.className = "news-change-art";
            artImage.src = String(entry.skillimage);
            artImage.alt = entry && entry.skillName ? String(entry.skillName) : "Skill art";
            artFrame.appendChild(artImage);
            item.appendChild(artFrame);
          }

          var copy = document.createElement("div");
          copy.className = "news-change-copy";

          var header = document.createElement("div");
          header.className = "news-change-header";
          if (entry && entry.changeType) {
            var typeBadge = document.createElement("span");
            typeBadge.className = "news-change-type " + String(entry.changeType);
            typeBadge.textContent = String(entry.changeType).toUpperCase();
            header.appendChild(typeBadge);
          }
          if (entry && (entry.skillName || entry.skillimage)) {
            var skillBadge = document.createElement("span");
            skillBadge.className = "news-change-skill";
            // The skill's art already shows above as the large
            // .news-change-art-frame image when entry.skillimage is set --
            // no need for a second, smaller copy of the same image here too.
            if (entry.skillName) {
              var skillName = document.createElement("span");
              skillName.textContent = String(entry.skillName);
              skillBadge.appendChild(skillName);
            }
            header.appendChild(skillBadge);
          }
          if (header.childNodes.length) {
            copy.appendChild(header);
          }

          var text = document.createElement("p");
          text.className = "news-change-text";
          text.textContent = entry && entry.text
            ? String(entry.text).replace(/\\n/g, "\n")
            : String(entry || "");
          copy.appendChild(text);

          item.appendChild(copy);
          entryContainer.appendChild(item);
        });

        groupNode.appendChild(groupCopy);
        changeList.appendChild(groupNode);
      });
      body.appendChild(changeList);
    }

    article.appendChild(body);
    return article;
  }

  function renderNewsFeed(posts) {
    if (!newsFeedContent) {
      return;
    }
    clearChildren(newsFeedContent);

    var list = Array.isArray(posts) ? posts : [];
    if (!list.length) {
      setNewsStatus("No news posts available yet.", "error");
      if (newsFeedCounter) {
        newsFeedCounter.textContent = "0 / 0";
      }
      if (newsPrevButton) {
        newsPrevButton.disabled = true;
      }
      if (newsNextButton) {
        newsNextButton.disabled = true;
      }
      return;
    }

    // The feed shows a page of posts at once; the arrows step a whole page newer or older.
    currentNewsPostIndex = Math.max(0, Math.min(currentNewsPostIndex, list.length - 1));
    currentNewsPostIndex -= currentNewsPostIndex % NEWS_PER_PAGE;
    var pageEnd = Math.min(list.length, currentNewsPostIndex + NEWS_PER_PAGE);
    for (var i = currentNewsPostIndex; i < pageEnd; i += 1) {
      if (i > currentNewsPostIndex) {
        var gap = document.createElement("hr");
        gap.className = "news-post-gap";
        newsFeedContent.appendChild(gap);
      }
      newsFeedContent.appendChild(renderNewsPost(list[i]));
    }
    if (newsFeedCounter) {
      newsFeedCounter.textContent = (pageEnd - currentNewsPostIndex > 1 ? (currentNewsPostIndex + 1) + "-" + pageEnd : String(pageEnd)) + " / " + list.length;
    }
    if (newsPrevButton) {
      newsPrevButton.disabled = currentNewsPostIndex <= 0;
    }
    if (newsNextButton) {
      newsNextButton.disabled = pageEnd >= list.length;
    }
    setNewsStatus("");
  }

  async function loadPublicNews() {
    if (!newsFeed) {
      return;
    }
    setNewsStatus("Loading news...");
    try {
      var response = await fetch("/api/news?arena=" + encodeURIComponent(activeHomeArena), {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setNewsStatus(data && data.error ? data.error : "Unable to load news posts.", "error");
        return;
      }
      publicNewsPosts = data && Array.isArray(data.posts) ? data.posts : [];
      renderNewsFeed(publicNewsPosts);
    } catch (error) {
      setNewsStatus("Unable to reach the server.", "error");
    }
  }

  function showPreviousNewsPost() {
    if (!publicNewsPosts.length || currentNewsPostIndex <= 0) {
      return;
    }
    currentNewsPostIndex = Math.max(0, currentNewsPostIndex - NEWS_PER_PAGE);
    renderNewsFeed(publicNewsPosts);
  }

  function showNextNewsPost() {
    if (!publicNewsPosts.length || currentNewsPostIndex + NEWS_PER_PAGE >= publicNewsPosts.length) {
      return;
    }
    currentNewsPostIndex += NEWS_PER_PAGE;
    renderNewsFeed(publicNewsPosts);
  }

  function resetNewsEditor() {
    if (newsAdminForm) {
      newsAdminForm.reset();
    }
    if (newsPostIdInput) {
      newsPostIdInput.value = "";
    }
    setNewsAdminStatus("");
  }

  function populateNewsEditor(post) {
    if (!post) {
      resetNewsEditor();
      return;
    }
    if (newsPostIdInput) {
      newsPostIdInput.value = post.id || "";
    }
    if (newsTitleInput) {
      newsTitleInput.value = post.title || "";
    }
    if (newsArenaInput) {
      newsArenaInput.value = post.arena === "pokemon" ? "pokemon" : "comic";
    }
    if (newsContentInput) {
      newsContentInput.value = buildNewsEditorText(post.blocks || []);
    }
    if (newsChangesInput) {
      newsChangesInput.value = Array.isArray(post.changes) ? post.changes.map(function (entry) {
        if (!entry || typeof entry !== "object") {
          return String(entry || "");
        }
        var parts = [];
        if (entry.changeType) {
          parts.push(String(entry.changeType).charAt(0).toUpperCase() + String(entry.changeType).slice(1));
        }
        if (entry.characterName) {
          parts.push(String(entry.characterName));
        }
        if (entry.skillName) {
          parts.push(String(entry.skillName));
        }
        parts.push(entry.text ? String(entry.text) : "");
        return parts.join(" | ");
      }).join("\n") : "";
    }
    setNewsAdminStatus("");
  }

  function renderAdminNewsPosts(posts) {
    if (!newsPostList) {
      return;
    }
    clearChildren(newsPostList);
    var list = Array.isArray(posts) ? posts : [];
    if (!list.length) {
      setNewsPostListStatus("No news posts yet.", "error");
      return;
    }
    list.forEach(function (post) {
      var entry = document.createElement("div");
      entry.className = "news-post-entry";

      var row = document.createElement("div");
      row.className = "news-post-entry-row";

      var button = document.createElement("button");
      button.type = "button";
      button.className = "news-post-entry";
      button.style.padding = "0";
      button.style.border = "0";
      button.style.background = "transparent";
      button.addEventListener("click", function () {
        populateNewsEditor(post);
      });

      var title = document.createElement("span");
      title.className = "news-post-entry-title";
      title.textContent = post && post.title ? String(post.title) : "Untitled Post";
      button.appendChild(title);

      var deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "news-post-delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", function () {
        deleteNewsPost(post && post.id ? String(post.id) : "");
      });

      row.appendChild(button);
      row.appendChild(deleteButton);
      entry.appendChild(row);

      var meta = document.createElement("span");
      meta.className = "news-post-entry-meta";
      meta.textContent = formatDateTime(post && post.updatedAt ? post.updatedAt : post && post.createdAt) +
        " | " + (post && post.author ? String(post.author) : "Unknown");
      entry.appendChild(meta);

      newsPostList.appendChild(entry);
    });
    setNewsPostListStatus("");
  }

  async function loadAdminNewsPosts() {
    if (!newsPostList) {
      return;
    }
    setNewsPostListStatus("Loading posts...");
    try {
      var response = await fetch("/api/admin/news", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setNewsPostListStatus(data && data.error ? data.error : "Unable to load news posts.", "error");
        return;
      }
      adminNewsPosts = data && Array.isArray(data.posts) ? data.posts : [];
      renderAdminNewsPosts(adminNewsPosts);
    } catch (error) {
      setNewsPostListStatus("Unable to reach the server.", "error");
    }
  }

  async function loadCharacterCatalog() {
    if (!newsChangesInput && !latestReleasesForm) {
      return;
    }
    try {
      var response = await fetch("/api/characters/catalog", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        return;
      }
      characterCatalog = data && Array.isArray(data.characters) ? data.characters : [];
      populateLatestReleaseSelectOptions();
    } catch (error) {}
  }

  function populateLatestReleaseSelectOptions() {
    if (!latestReleaseSelects.length) {
      return;
    }
    var characters = Array.isArray(characterCatalog)
      ? characterCatalog.filter(function (character) {
          return getCatalogCharacterArena(character) === activeLatestReleasesArena;
        }).slice()
      : [];
    characters.sort(function (left, right) {
      return String(left && left.name ? left.name : "").localeCompare(String(right && right.name ? right.name : ""));
    });
    latestReleaseSelects.forEach(function (select) {
      if (!select) {
        return;
      }
      var selectedValue = select.value || "";
      clearChildren(select);
      var placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "None";
      select.appendChild(placeholder);
      characters.forEach(function (character) {
        var option = document.createElement("option");
        option.value = character && character.characterId ? String(character.characterId) : "";
        option.textContent = character && character.name ? String(character.name) : option.value;
        select.appendChild(option);
      });
      select.value = selectedValue;
      if (select.value !== selectedValue) {
        select.value = "";
      }
    });
  }

  function populateLatestReleasesEditor(releases) {
    adminLatestReleases = Array.isArray(releases) ? releases.slice(0, 3) : [];
    latestReleaseSelects.forEach(function (select, index) {
      if (!select) {
        return;
      }
      var entry = adminLatestReleases[index] || null;
      select.value = entry && entry.characterId ? String(entry.characterId) : "";
    });
    setLatestReleasesStatus("");
  }

  function setActiveLatestReleasesArena(arena) {
    activeLatestReleasesArena = arena === "pokemon" ? "pokemon" : "comic";
    if (latestReleasesArenaButtons.comic) {
      latestReleasesArenaButtons.comic.classList.toggle("active", activeLatestReleasesArena === "comic");
    }
    if (latestReleasesArenaButtons.pokemon) {
      latestReleasesArenaButtons.pokemon.classList.toggle("active", activeLatestReleasesArena === "pokemon");
    }
    if (latestReleasesArenaTitle) {
      latestReleasesArenaTitle.textContent =
        activeLatestReleasesArena === "pokemon"
          ? "Latest Pokemon Character Releases"
          : "Latest Comic Character Releases";
    }
    if (latestReleasesSaveButton) {
      latestReleasesSaveButton.textContent =
        activeLatestReleasesArena === "pokemon" ? "Save Pokemon Releases" : "Save Releases";
    }
    populateLatestReleaseSelectOptions();
  }

  async function loadAdminLatestReleases() {
    if (!latestReleasesForm) {
      return;
    }
    setLatestReleasesStatus("Loading latest releases...");
    try {
      var response = await fetch("/api/admin/latest-releases?arena=" + encodeURIComponent(activeLatestReleasesArena), {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setLatestReleasesStatus(data && data.error ? data.error : "Unable to load latest releases.", "error");
        return;
      }
      setActiveLatestReleasesArena(data && data.arena ? data.arena : activeLatestReleasesArena);
      populateLatestReleasesEditor(data && Array.isArray(data.releases) ? data.releases : []);
    } catch (error) {
      setLatestReleasesStatus("Unable to reach the server.", "error");
    }
  }

  async function saveAdminLatestReleases() {
    if (!latestReleasesForm) {
      return;
    }
    var payload = {
      arena: activeLatestReleasesArena,
      releases: latestReleaseSelects.map(function (select) {
        return {
          characterId: select && select.value ? String(select.value) : ""
        };
      })
    };
    if (latestReleasesSaveButton) {
      latestReleasesSaveButton.disabled = true;
    }
    setLatestReleasesStatus("Saving latest releases...");
    try {
      var response = await fetch("/api/admin/latest-releases", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setLatestReleasesStatus(data && data.error ? data.error : "Unable to save latest releases.", "error");
        return;
      }
      populateLatestReleasesEditor(data && Array.isArray(data.releases) ? data.releases : []);
      setLatestReleasesStatus("Latest character releases updated.", "success");
      loadAdminLatestReleases();
    } catch (error) {
      setLatestReleasesStatus("Unable to reach the server.", "error");
    } finally {
      if (latestReleasesSaveButton) {
        latestReleasesSaveButton.disabled = false;
      }
    }
  }

  async function loadMaintenanceMode() {
    if (!maintenanceModeToggleButton) {
      return;
    }
    setMaintenanceModeStatus("Loading maintenance mode...");
    try {
      var response = await fetch("/api/admin/maintenance", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setMaintenanceModeStatus(data && data.error ? data.error : "Unable to load maintenance mode.", "error");
        return;
      }
      maintenanceModeEnabled = !!(data && data.enabled);
      renderMaintenanceModeState();
    } catch (error) {
      setMaintenanceModeStatus("Unable to reach the server.", "error");
    }
  }

  async function toggleMaintenanceMode() {
    if (!maintenanceModeToggleButton) {
      return;
    }
    maintenanceModeToggleButton.disabled = true;
    setMaintenanceModeStatus(maintenanceModeEnabled ? "Disabling maintenance mode..." : "Enabling maintenance mode...");
    try {
      var response = await fetch("/api/admin/maintenance", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify({
          enabled: !maintenanceModeEnabled
        })
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setMaintenanceModeStatus(data && data.error ? data.error : "Unable to update maintenance mode.", "error");
        return;
      }
      maintenanceModeEnabled = !!(data && data.enabled);
      renderMaintenanceModeState();
    } catch (error) {
      setMaintenanceModeStatus("Unable to reach the server.", "error");
    } finally {
      maintenanceModeToggleButton.disabled = false;
    }
  }

  async function saveNewsPost() {
    if (!newsTitleInput) {
      return;
    }
    var title = String(newsTitleInput.value || "").trim();
    if (!title) {
      setNewsAdminStatus("Title is required.", "error");
      return;
    }
    var blocks = buildNewsBlocksFromText(newsContentInput && newsContentInput.value ? newsContentInput.value : "");
    var changes = parseNewsChanges(newsChangesInput && newsChangesInput.value ? newsChangesInput.value : "");
    var payload = {
      title: title,
      arena: newsArenaInput && newsArenaInput.value === "pokemon" ? "pokemon" : "comic",
      blocks: blocks,
      paragraphs: buildNewsParagraphsFromBlocks(blocks),
      changes: changes
    };
    var postId = newsPostIdInput && newsPostIdInput.value ? String(newsPostIdInput.value) : "";
    var endpoint = postId ? "/api/admin/news/" + encodeURIComponent(postId) : "/api/admin/news";
    var method = postId ? "PUT" : "POST";

    if (newsSaveButton) {
      newsSaveButton.disabled = true;
    }
    setNewsAdminStatus(postId ? "Updating post..." : "Creating post...");
    try {
      var response = await fetch(endpoint, {
        method: method,
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setNewsAdminStatus(data && data.error ? data.error : "Unable to save news post.", "error");
        return;
      }
      setNewsAdminStatus("News post saved.", "success");
      populateNewsEditor(data && data.post ? data.post : null);
      loadAdminNewsPosts();
      loadPublicNews();
    } catch (error) {
      setNewsAdminStatus("Unable to reach the server.", "error");
    } finally {
      if (newsSaveButton) {
        newsSaveButton.disabled = false;
      }
    }
  }

  async function deleteNewsPost(postId) {
    if (!postId) {
      return;
    }
    setNewsAdminStatus("Deleting post...");
    try {
      var response = await fetch("/api/admin/news/" + encodeURIComponent(postId), {
        method: "DELETE",
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        setNewsAdminStatus(data && data.error ? data.error : "Unable to delete news post.", "error");
        return;
      }
      if (newsPostIdInput && newsPostIdInput.value === postId) {
        resetNewsEditor();
      }
      setNewsAdminStatus("News post deleted.", "success");
      loadAdminNewsPosts();
      loadPublicNews();
    } catch (error) {
      setNewsAdminStatus("Unable to reach the server.", "error");
    }
  }

  function renderWinrates(entries) {
    if (!winratesGrid) {
      return;
    }
    clearChildren(winratesGrid);

    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      setWinratesStatus("No ladder character stats available yet.", "error");
      return;
    }

    list.forEach(function (entry) {
      var card = document.createElement("article");
      card.className = "winrate-card";

      var image = document.createElement("img");
      image.className = "winrate-face";
      image.src = entry && entry.facePicture ? String(entry.facePicture) : defaultProfileAvatar;
      image.alt = entry && entry.name ? String(entry.name) : "Character";
      card.appendChild(image);

      var content = document.createElement("div");
      content.className = "winrate-content";

      var name = document.createElement("h3");
      name.className = "winrate-name";
      name.textContent = entry && entry.name ? String(entry.name) : "Unknown Character";
      content.appendChild(name);

      var wins = document.createElement("p");
      wins.className = "winrate-stat";
      wins.textContent = "Total Games Won: " + formatInteger(entry && entry.totalGamesWon);
      content.appendChild(wins);

      var matches = document.createElement("p");
      matches.className = "winrate-stat";
      matches.textContent = "Total Matches Played: " + formatInteger(entry && entry.totalMatchesPlayed);
      content.appendChild(matches);

      card.appendChild(content);
      winratesGrid.appendChild(card);
    });
  }

  async function loadAdminWinrates() {
    if (!winratesGrid) {
      return;
    }

    var winratesArenaName = activeHomeArena === "pokemon" ? "Pokemon Arena" : "Comic Arena";
    var winratesPageTitle = document.getElementById("winrates-page-title");
    var winratesBoardTitle = document.getElementById("winrates-board-title");
    if (winratesPageTitle) winratesPageTitle.textContent = winratesArenaName + " Character Winrates";
    if (winratesBoardTitle) winratesBoardTitle.textContent = winratesArenaName + " Battle Board";
    setWinratesStatus("Loading " + winratesArenaName + " character winrates...");
    try {
      var response = await fetch("/api/admin/winrates?arena=" + encodeURIComponent(activeHomeArena), {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setWinratesStatus(data && data.error ? data.error : "Unable to load winrates.", "error");
        return;
      }

      renderWinrates(data && Array.isArray(data.characters) ? data.characters : []);
      setWinratesStatus("");
    } catch (error) {
      setWinratesStatus("Unable to reach the server.", "error");
    }
  }

  function setupTopTeams() {
    var showTeams = document.getElementById("show-top-teams");
    if (!showTeams) return;

    var showCharacters = document.getElementById("show-character-winrates");
    var characterPanel = document.getElementById("character-winrates-panel");
    var teamPanel = document.getElementById("top-teams-panel");
    var mode = document.getElementById("top-teams-mode");
    var days = document.getElementById("top-teams-days");
    var status = document.getElementById("top-teams-status");
    var table = document.getElementById("top-teams-table");
    var rows = document.getElementById("top-teams-rows");
    var request = 0;

    async function loadTeams() {
      var current = ++request;
      table.hidden = true;
      status.textContent = "Loading top teams…";
      var query = new URLSearchParams({ arena: activeHomeArena, mode: mode.value, days: days.value });
      try {
        var response = await fetch("/api/admin/top-teams?" + query, { credentials: "same-origin" });
        var data = await response.json();
        if (current !== request) return;
        if (!response.ok) {
          status.textContent = data.error || "Unable to load top teams.";
          return;
        }

        rows.replaceChildren();
        data.teams.forEach(function (team) {
          var row = rows.insertRow();
          var names = document.createElement("th");
          names.scope = "row";
          names.textContent = team.characters.map(function (character) { return character.name; }).join(" · ");
          row.appendChild(names);
          [
            formatInteger(team.picks),
            team.pickRate.toFixed(2) + "%",
            formatInteger(team.wins),
            team.winRate.toFixed(2) + "%"
          ].forEach(function (value) {
            row.insertCell().textContent = value;
          });
        });
        table.hidden = data.teams.length === 0;
        status.textContent = data.teams.length
          ? "Top " + data.teams.length + " teams by pick rate across " + formatInteger(data.totalPicks) + " team picks."
          : "No teams found for these filters.";
      } catch (error) {
        if (current === request) status.textContent = "Unable to load top teams.";
      }
    }

    function selectView(teams) {
      characterPanel.hidden = teams;
      teamPanel.hidden = !teams;
      showCharacters.setAttribute("aria-pressed", String(!teams));
      showTeams.setAttribute("aria-pressed", String(teams));
      if (teams) loadTeams();
    }

    showTeams.addEventListener("click", function () { selectView(true); });
    showCharacters.addEventListener("click", function () { selectView(false); });
    mode.addEventListener("change", loadTeams);
    days.addEventListener("change", loadTeams);
  }

  function openPlayerAccountModal() {
    if (!playerAccountOverlay) {
      return;
    }
    playerAccountOverlay.classList.add("visible");
  }

  function closePlayerAccountModal() {
    if (!playerAccountOverlay) {
      return;
    }
    playerAccountOverlay.classList.remove("visible");
    setPlayerAccountStatus("");
  }

  async function openAdminUser(username) {
    if (!username) {
      return;
    }

    setPlayerAccountStatus("Loading account...");
    try {
      var response = await fetch("/api/admin/users/" + encodeURIComponent(username), {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setPlayerAccountStatus(data && data.error ? data.error : "Unable to load player account.", "error");
        openPlayerAccountModal();
        return;
      }

      selectedAdminAccountUsername = username;
      if (playerAccountFfTester) playerAccountFfTester.checked = data.document?.finalFantasyArenaTester === true;
      setText(playerAccountUsername, data && data.username ? data.username : username);
      setText(playerAccountRole, data && data.role ? formatRole(data.role) : "Player");
      setText(playerAccountLadderRatio, data && data.ladderRatio ? data.ladderRatio : "0.00%");
      if (playerAccountEditor) {
        playerAccountEditor.value = JSON.stringify(data && data.document ? data.document : {}, null, 2);
      }
      setPlayerAccountStatus("");
      openPlayerAccountModal();
    } catch (error) {
      setPlayerAccountStatus("Unable to reach the server.", "error");
      openPlayerAccountModal();
    }
  }

  function renderPlayerAccounts(entries) {
    if (!playerAccountsList) {
      return;
    }
    clearChildren(playerAccountsList);

    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      setPlayerAccountsStatus("No player accounts found.", "error");
      return;
    }

    list.forEach(function (entry) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "player-account-entry";
      button.addEventListener("click", function () {
        openAdminUser(entry && entry.username ? String(entry.username) : "");
      });

      var name = document.createElement("span");
      name.className = "player-account-entry-name";
      name.textContent = entry && entry.username ? String(entry.username) : "Unknown";
      button.appendChild(name);

      var meta = document.createElement("span");
      meta.className = "player-account-entry-meta";
      meta.textContent =
        (entry && entry.role ? formatRole(entry.role) : "Player") +
        " | " +
        (entry && entry.ladderRatio ? String(entry.ladderRatio) : "0.00%");
      button.appendChild(meta);

      playerAccountsList.appendChild(button);
    });
  }

  function filterAndRenderPlayerAccounts() {
    var query = String(playerAccountsSearch && playerAccountsSearch.value ? playerAccountsSearch.value : "")
      .trim()
      .toLowerCase();
    var filteredEntries = adminUserEntries.filter(function (entry) {
      var username = entry && entry.username ? String(entry.username).toLowerCase() : "";
      var role = entry && entry.role ? String(entry.role).toLowerCase() : "";
      return !query || username.indexOf(query) !== -1 || role.indexOf(query) !== -1;
    });
    renderPlayerAccounts(filteredEntries);
    if (query && !filteredEntries.length) {
      setPlayerAccountsStatus("No player accounts match that search.", "error");
      return;
    }
    setPlayerAccountsStatus("");
  }

  async function loadAdminUsers() {
    if (!playerAccountsList) {
      return;
    }

    setPlayerAccountsStatus("Loading player accounts...");
    try {
      var response = await fetch("/api/admin/users", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setPlayerAccountsStatus(data && data.error ? data.error : "Unable to load player accounts.", "error");
        return;
      }

      adminUserEntries = data && Array.isArray(data.users) ? data.users : [];
      filterAndRenderPlayerAccounts();
    } catch (error) {
      setPlayerAccountsStatus("Unable to reach the server.", "error");
    }
  }

  async function saveAdminUser() {
    if (!playerAccountEditor || !selectedAdminAccountUsername) {
      return;
    }

    var documentValue = null;
    try {
      documentValue = JSON.parse(playerAccountEditor.value || "{}");
      if (!documentValue || typeof documentValue !== "object" || Array.isArray(documentValue)) throw new Error("Invalid account document");
      if (playerAccountFfTester) documentValue.finalFantasyArenaTester = playerAccountFfTester.checked;
    } catch (error) {
      setPlayerAccountStatus("Account document must be valid JSON.", "error");
      return;
    }

    if (playerAccountSave) {
      playerAccountSave.disabled = true;
    }
    setPlayerAccountStatus("Saving account...");
    try {
      var response = await fetch("/api/admin/users/" + encodeURIComponent(selectedAdminAccountUsername), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify(documentValue)
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setPlayerAccountStatus(data && data.error ? data.error : "Unable to update player account.", "error");
        return;
      }

      selectedAdminAccountUsername =
        data && data.user && data.user.username
          ? String(data.user.username)
          : selectedAdminAccountUsername;
      if (playerAccountEditor) {
        playerAccountEditor.value = JSON.stringify(data && data.user ? data.user : documentValue, null, 2);
      }
      setText(playerAccountUsername, selectedAdminAccountUsername);
      setText(playerAccountRole, formatRole(data && data.user && data.user.role ? data.user.role : "player"));
      var updatedProfile = data && data.user && data.user.profile ? data.user.profile : {};
      var wins = Number(updatedProfile && updatedProfile.ladder && updatedProfile.ladder.wins) || 0;
      var losses = Number(updatedProfile && updatedProfile.ladder && updatedProfile.ladder.losses) || 0;
      var total = wins + losses;
      setText(playerAccountLadderRatio, total > 0 ? ((wins / total) * 100).toFixed(2) + "%" : "0.00%");
      setPlayerAccountStatus("Player account updated.");
      loadAdminUsers();
    } catch (error) {
      setPlayerAccountStatus("Unable to reach the server.", "error");
    } finally {
      if (playerAccountSave) {
        playerAccountSave.disabled = false;
      }
    }
  }

  function setCharacterEditorStatus(message, state) {
    if (!characterEditorStatus) {
      return;
    }
    characterEditorStatus.textContent = message || "";
    if (state) {
      characterEditorStatus.dataset.state = state;
      return;
    }
    delete characterEditorStatus.dataset.state;
  }

  function setCharacterEditorModalStatus(message, state) {
    if (!characterEditorModalStatus) {
      return;
    }
    characterEditorModalStatus.textContent = message || "";
    if (state) {
      characterEditorModalStatus.dataset.state = state;
      return;
    }
    delete characterEditorModalStatus.dataset.state;
  }

  function openCharacterEditorModal() {
    if (!characterEditorOverlay) {
      return;
    }
    characterEditorOverlay.classList.add("visible");
    characterEditorOverlay.setAttribute("aria-hidden", "false");
  }

  function closeCharacterEditorModal() {
    if (!characterEditorOverlay) {
      return;
    }
    characterEditorOverlay.classList.remove("visible");
    characterEditorOverlay.setAttribute("aria-hidden", "true");
    selectedAdminCharacterId = "";
    setCharacterEditorModalStatus("");
  }

  function renderAdminCharacters(entries) {
    if (!characterEditorGrid) {
      return;
    }
    clearChildren(characterEditorGrid);

    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      setCharacterEditorStatus("No characters found.", "error");
      return;
    }

    list.forEach(function (entry) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "character-editor-card";
      button.addEventListener("click", function () {
        openAdminCharacter(entry && entry.characterId ? String(entry.characterId) : "");
      });

      var face = document.createElement("img");
      face.className = "character-editor-card-face";
      face.alt = (entry && entry.name ? String(entry.name) : "Character") + " face";
      face.src = entry && entry.facePicture ? String(entry.facePicture) : defaultProfileAvatar;
      button.appendChild(face);

      var copy = document.createElement("div");

      var name = document.createElement("span");
      name.className = "character-editor-card-name";
      name.textContent = entry && entry.name ? String(entry.name) : "Unknown";
      copy.appendChild(name);

      var meta = document.createElement("span");
      meta.className = "character-editor-card-id";
      meta.textContent = entry && entry.characterId ? String(entry.characterId) : "";
      copy.appendChild(meta);

      button.appendChild(copy);
      characterEditorGrid.appendChild(button);
    });
  }

  function getLocalCharacterEditorEntries() {
    if (typeof characters === "undefined" || !Array.isArray(characters)) {
      return [];
    }

    return characters.map(function (character) {
      return {
        characterId: character && character.characterId ? String(character.characterId) : "",
        name: character && character.name ? String(character.name) : "",
        facePicture: character && character.facePicture ? String(character.facePicture) : "",
        skills: Array.isArray(character && character.skills)
          ? character.skills.map(function (skill) {
              return {
                id: skill && skill.id ? String(skill.id) : "",
                name: skill && skill.name ? String(skill.name) : "",
                skillimage: skill && skill.skillimage ? String(skill.skillimage) : ""
              };
            })
          : []
      };
    });
  }

  function findLocalCharacterEditorRecord(characterId) {
    if (!characterId || typeof characters === "undefined" || !Array.isArray(characters)) {
      return null;
    }

    return (
      characters.find(function (character) {
        return character && String(character.characterId || "") === String(characterId);
      }) || null
    );
  }

  function getCharacterEditorRoleValue(character) {
    var role = character && typeof character.role === "string" ? character.role : "";
    return role.trim();
  }

  function setCharacterEditorRoleValue(character) {
    if (!characterEditorRole) {
      return;
    }
    characterEditorRole.value = getCharacterEditorRoleValue(character);
  }

  function syncCharacterEditorRoleToJson() {
    if (!characterEditorJson || !characterEditorRole) {
      return;
    }
    var parsed = null;
    try {
      parsed = JSON.parse(characterEditorJson.value || "{}");
    } catch (error) {
      return;
    }
    var role = String(characterEditorRole.value || "").trim();
    if (role) {
      parsed.role = role;
    } else {
      delete parsed.role;
    }
    characterEditorJson.value = JSON.stringify(parsed, null, 2);
  }

  function syncCharacterEditorRoleFromJson() {
    if (!characterEditorJson || !characterEditorRole) {
      return;
    }
    try {
      setCharacterEditorRoleValue(JSON.parse(characterEditorJson.value || "{}"));
    } catch (error) {
      return;
    }
  }

  function filterAndRenderAdminCharacters() {
    var query = String(characterEditorSearch && characterEditorSearch.value ? characterEditorSearch.value : "")
      .trim()
      .toLowerCase();
    var filteredEntries = adminCharacterEntries.filter(function (entry) {
      var name = entry && entry.name ? String(entry.name).toLowerCase() : "";
      var characterId = entry && entry.characterId ? String(entry.characterId).toLowerCase() : "";
      return !query || name.indexOf(query) !== -1 || characterId.indexOf(query) !== -1;
    });
    renderAdminCharacters(filteredEntries);
    if (query && !filteredEntries.length) {
      setCharacterEditorStatus("No characters match that search.", "error");
      return;
    }
    setCharacterEditorStatus("");
  }

  async function loadAdminCharacters() {
    if (!characterEditorGrid) {
      return;
    }

    setCharacterEditorStatus("Loading characters...");
    try {
      var response = await fetch("/api/admin/characters", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setCharacterEditorStatus(data && data.error ? data.error : "Unable to load characters.", "error");
        return;
      }

      adminCharacterEntries = data && Array.isArray(data.characters) ? data.characters : [];
      getLocalCharacterEditorEntries().forEach(function (localEntry) {
        if (
          localEntry.characterId &&
          !adminCharacterEntries.some(function (entry) {
            return entry && entry.characterId === localEntry.characterId;
          })
        ) {
          adminCharacterEntries.push(localEntry);
        }
      });
      filterAndRenderAdminCharacters();
    } catch (error) {
      adminCharacterEntries = getLocalCharacterEditorEntries();
      filterAndRenderAdminCharacters();
      if (!adminCharacterEntries.length) {
        setCharacterEditorStatus("Unable to reach the server.", "error");
      }
    }
  }

  async function openAdminCharacter(characterId) {
    if (!characterId) {
      return;
    }

    selectedAdminCharacterId = characterId;
    setText(characterEditorName, "Loading...");
    setText(characterEditorId, characterId);
    if (characterEditorFace) {
      characterEditorFace.src = defaultProfileAvatar;
    }
    if (characterEditorJson) {
      characterEditorJson.value = "";
    }
    setCharacterEditorRoleValue(null);
    setCharacterEditorModalStatus("Loading character...");
    openCharacterEditorModal();

    try {
      var response = await fetch("/api/admin/characters/" + encodeURIComponent(characterId), {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        var fallbackCharacter = findLocalCharacterEditorRecord(characterId);
        if (fallbackCharacter) {
          setText(characterEditorName, fallbackCharacter.name ? fallbackCharacter.name : characterId);
          setText(characterEditorId, fallbackCharacter.characterId ? fallbackCharacter.characterId : characterId);
          if (characterEditorFace) {
            characterEditorFace.src = fallbackCharacter.facePicture ? fallbackCharacter.facePicture : defaultProfileAvatar;
          }
          if (characterEditorJson) {
            characterEditorJson.value = JSON.stringify(fallbackCharacter, null, 2);
          }
          setCharacterEditorRoleValue(fallbackCharacter);
          setCharacterEditorModalStatus("Loaded from local characters.js.");
          return;
        }
        setCharacterEditorModalStatus(data && data.error ? data.error : "Unable to load character.", "error");
        return;
      }

      var character = data && data.character ? data.character : {};
      setText(characterEditorName, character && character.name ? character.name : characterId);
      setText(characterEditorId, character && character.characterId ? character.characterId : characterId);
      if (characterEditorFace) {
        characterEditorFace.src = character && character.facePicture ? character.facePicture : defaultProfileAvatar;
      }
      if (characterEditorJson) {
        characterEditorJson.value = JSON.stringify(character, null, 2);
      }
      setCharacterEditorRoleValue(character);
      setCharacterEditorModalStatus("");
    } catch (error) {
      var localCharacter = findLocalCharacterEditorRecord(characterId);
      if (localCharacter) {
        setText(characterEditorName, localCharacter.name ? localCharacter.name : characterId);
        setText(characterEditorId, localCharacter.characterId ? localCharacter.characterId : characterId);
        if (characterEditorFace) {
          characterEditorFace.src = localCharacter.facePicture ? localCharacter.facePicture : defaultProfileAvatar;
        }
        if (characterEditorJson) {
          characterEditorJson.value = JSON.stringify(localCharacter, null, 2);
        }
        setCharacterEditorRoleValue(localCharacter);
        setCharacterEditorModalStatus("Loaded from local characters.js.");
        return;
      }
      setCharacterEditorModalStatus("Unable to reach the server.", "error");
    }
  }

  async function saveAdminCharacter() {
    if (!characterEditorJson || !selectedAdminCharacterId) {
      return;
    }

    syncCharacterEditorRoleToJson();
    var nextCharacter = null;
    try {
      nextCharacter = JSON.parse(characterEditorJson.value || "{}");
    } catch (error) {
      setCharacterEditorModalStatus("Character data must be valid JSON.", "error");
      return;
    }

    if (characterEditorSave) {
      characterEditorSave.disabled = true;
    }
    setCharacterEditorModalStatus("Saving character...");
    try {
      var response = await fetch("/api/admin/characters/" + encodeURIComponent(selectedAdminCharacterId), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify(nextCharacter)
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setCharacterEditorModalStatus(data && data.error ? data.error : "Unable to update character.", "error");
        return;
      }

      var savedCharacter = data && data.character ? data.character : nextCharacter;
      selectedAdminCharacterId =
        savedCharacter && savedCharacter.characterId ? String(savedCharacter.characterId) : selectedAdminCharacterId;
      if (characterEditorJson) {
        characterEditorJson.value = JSON.stringify(savedCharacter, null, 2);
      }
      setCharacterEditorRoleValue(savedCharacter);
      setText(characterEditorName, savedCharacter && savedCharacter.name ? savedCharacter.name : selectedAdminCharacterId);
      setText(characterEditorId, selectedAdminCharacterId);
      if (characterEditorFace) {
        characterEditorFace.src = savedCharacter && savedCharacter.facePicture ? savedCharacter.facePicture : defaultProfileAvatar;
      }
      var gitMessage = data && data.git && data.git.message ? String(data.git.message) : "";
      var gitError = data && data.git && data.git.error ? String(data.git.error) : "";
      var gitWarning = data && data.git && data.git.warning;
      setCharacterEditorModalStatus(
        gitWarning
          ? "Character updated locally. " + (gitError || gitMessage || "Git sync did not complete.")
          : gitMessage
            ? "Character updated. " + gitMessage
            : "Character updated.",
        gitWarning ? "warning" : "success"
      );
      loadAdminCharacters();
      loadCharacterCatalog();
    } catch (error) {
      setCharacterEditorModalStatus("Unable to reach the server.", "error");
    } finally {
      if (characterEditorSave) {
        characterEditorSave.disabled = false;
      }
    }
  }

  async function exportAdminCharacters() {
    if (!characterEditorExport) {
      return;
    }

    characterEditorExport.disabled = true;
    setCharacterEditorStatus("Preparing characters.js export...");
    try {
      var response = await fetch("/api/admin/characters/export", {
        credentials: "same-origin"
      });

      if (!response.ok) {
        var errorData = await response.json().catch(function () {
          return {};
        });
        setCharacterEditorStatus(
          errorData && errorData.error ? errorData.error : "Unable to export characters.js.",
          "error"
        );
        return;
      }

      var fileBlob = await response.blob();
      var downloadUrl = window.URL.createObjectURL(fileBlob);
      var downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = "characters.js";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      window.URL.revokeObjectURL(downloadUrl);
      setCharacterEditorStatus("Downloaded characters.js from the live server.", "success");
    } catch (error) {
      setCharacterEditorStatus("Unable to reach the server.", "error");
    } finally {
      characterEditorExport.disabled = false;
    }
  }

  async function syncAdminCharactersToGithub() {
    if (!characterEditorSyncGithub) {
      return;
    }

    if (!confirm("Are you sure you want to commit and push all character changes to GitHub?")) {
      return;
    }

    characterEditorSyncGithub.disabled = true;
    setCharacterEditorStatus("Syncing with GitHub...");
    try {
      var response = await fetch("/api/admin/git/sync", {
        method: "POST",
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setCharacterEditorStatus(
          data && data.error ? data.error : "Unable to sync with GitHub.",
          "error"
        );
        return;
      }

      setCharacterEditorStatus(data && data.message ? data.message : "Changes synced to GitHub.", "success");
    } catch (error) {
      setCharacterEditorStatus("Unable to reach the server.", "error");
    } finally {
      characterEditorSyncGithub.disabled = false;
    }
  }

  async function resetAdminWinrates() {
    if (!resetWinratesButton) {
      return;
    }

    resetWinratesButton.disabled = true;
    setWinratesStatus("Resetting winrates...");
    try {
      var response = await fetch("/api/admin/winrates/reset?arena=" + encodeURIComponent(activeHomeArena), {
        method: "POST",
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });

      if (!response.ok) {
        setWinratesStatus(data && data.error ? data.error : "Unable to reset winrates.", "error");
        return;
      }

      setWinratesStatus("Winrates reset.");
      await loadAdminWinrates();
    } catch (error) {
      setWinratesStatus("Unable to reach the server.", "error");
    } finally {
      resetWinratesButton.disabled = false;
    }
  }

  function setClanRegisterStatus(message) {
    if (!clanRegisterStatus) {
      return;
    }
    clanRegisterStatus.textContent = message || "";
  }

  function setHiddenState(node, shouldHide) {
    if (!node) {
      return;
    }
    node.hidden = !!shouldHide;
    node.style.display = shouldHide ? "none" : "";
  }

  function clanRankHasPermission(rankKey, permission) {
    var map = {
      clanLeader: {
        invite: true,
        assignRanks: true,
        manageInfo: true,
        manageAvatar: true
      },
      leader: {
        invite: true,
        assignRanks: true,
        manageInfo: false,
        manageAvatar: true
      },
      captain: {
        invite: true,
        assignRanks: true,
        manageInfo: false,
        manageAvatar: false
      },
      lieutenant: {
        invite: true,
        assignRanks: false,
        manageInfo: false,
        manageAvatar: false
      },
      member: {
        invite: false,
        assignRanks: false,
        manageInfo: false,
        manageAvatar: false
      },
      trial: {
        invite: false,
        assignRanks: false,
        manageInfo: false,
        manageAvatar: false
      }
    };
    return !!(map[String(rankKey || "member")] && map[String(rankKey || "member")][permission]);
  }

  function updateClanPanelState(clan) {
    var hasClan = !!(clan && clan.name);
    var rankKey = clan && clan.rankKey ? String(clan.rankKey) : "member";
    setHiddenState(clanRecruitmentCard, !hasClan || !clanRankHasPermission(rankKey, "invite"));
    setHiddenState(clanStylesCard, !hasClan || !clanRankHasPermission(rankKey, "manageInfo"));
    setHiddenState(clanManagementCard, !hasClan || !clanRankHasPermission(rankKey, "assignRanks"));
    setHiddenState(clanAvatarCard, !hasClan || !clanRankHasPermission(rankKey, "manageAvatar"));
    setHiddenState(clanInvitationsCard, false);
    setHiddenState(leaveClanCard, !hasClan);
    setHiddenState(clanRegisterCard, hasClan);
    if (clanRegisterOpen) {
      clanRegisterOpen.disabled = hasClan;
    }
    if (!hasClan && clanRegisterNameInput) {
      clanRegisterNameInput.value = "";
    }
    if (!hasClan && clanRegisterAbbreviationInput) {
      clanRegisterAbbreviationInput.value = "";
    }
    if (!hasClan && clanRegisterBioInput) {
      clanRegisterBioInput.value = "";
    }
  }

  function setChangeBackgroundsStatus(message, state) {
    if (!changeBackgroundsStatus) {
      return;
    }
    changeBackgroundsStatus.textContent = message || "";
    if (state) {
      changeBackgroundsStatus.dataset.state = state;
      return;
    }
    delete changeBackgroundsStatus.dataset.state;
  }

  function setLeaveClanStatus(message) {
    if (!leaveClanStatus) {
      return;
    }
    leaveClanStatus.textContent = message || "";
  }

  function setClanRecruitmentStatus(message) {
    if (!clanRecruitmentStatus) {
      return;
    }
    clanRecruitmentStatus.textContent = message || "";
  }

  function setClanInfoStatus(message) {
    if (!clanInfoStatus) {
      return;
    }
    clanInfoStatus.textContent = message || "";
  }

  function setClanAvatarStatus(message, state) {
    if (!clanAvatarStatus) {
      return;
    }
    clanAvatarStatus.textContent = message || "";
    if (state) {
      clanAvatarStatus.dataset.state = state;
      return;
    }
    delete clanAvatarStatus.dataset.state;
  }

  function setClanInvitationsStatus(message) {
    if (!clanInvitationsStatus) {
      return;
    }
    clanInvitationsStatus.textContent = message || "";
  }

  function setClanManagementStatus(message) {
    if (!clanManagementStatus) {
      return;
    }
    clanManagementStatus.textContent = message || "";
  }

  function getClanCustomRankNames() {
    var clan = currentSessionUser && currentSessionUser.profile ? currentSessionUser.profile.clan : null;
    var customRankNames = clan && clan.customRankNames ? clan.customRankNames : {};
    return {
      clanLeader: Array.isArray(customRankNames.clanLeader) ? customRankNames.clanLeader.slice() : [],
      leader: Array.isArray(customRankNames.leader) ? customRankNames.leader.slice() : [],
      captain: Array.isArray(customRankNames.captain) ? customRankNames.captain.slice() : [],
      lieutenant: Array.isArray(customRankNames.lieutenant) ? customRankNames.lieutenant.slice() : [],
      member: Array.isArray(customRankNames.member) ? customRankNames.member.slice() : [],
      trial: Array.isArray(customRankNames.trial) ? customRankNames.trial.slice() : []
    };
  }

  function getClanRankDisplayLabel(clan) {
    if (!clan) {
      return "-";
    }
    if (clan.customRankName) {
      return String(clan.customRankName);
    }
    if (clan.rankKey && defaultClanRankLabels[clan.rankKey]) {
      return defaultClanRankLabels[clan.rankKey];
    }
    return clan.rank || "-";
  }

  function updateClanRankSelectLabels() {
    if (clanRankTierSelect && clanRankTierSelect.options) {
      Array.prototype.forEach.call(clanRankTierSelect.options, function (option) {
        var key = String(option.value || "");
        option.textContent = defaultClanRankLabels[key] || defaultClanRankLabels.member;
      });
    }
    if (clanMemberRankSelect) {
      var previousValue = String(clanMemberRankSelect.value || "");
      clearChildren(clanMemberRankSelect);
      var rankNames = getClanCustomRankNames();
      Object.keys(defaultClanRankLabels).forEach(function (key) {
        var baseOption = document.createElement("option");
        baseOption.value = key + "|";
        baseOption.textContent = defaultClanRankLabels[key];
        clanMemberRankSelect.appendChild(baseOption);

        rankNames[key].forEach(function (customLabel) {
          var customOption = document.createElement("option");
          customOption.value = key + "|" + encodeURIComponent(customLabel);
          customOption.textContent = customLabel + " (Based On " + defaultClanRankLabels[key] + ")";
          clanMemberRankSelect.appendChild(customOption);
        });
      });
      if (previousValue) {
        clanMemberRankSelect.value = previousValue;
      }
      if (!clanMemberRankSelect.value && clanMemberRankSelect.options.length) {
        clanMemberRankSelect.selectedIndex = 0;
      }
    }
  }

  function syncSelectedCustomRankName() {
    if (!clanRankTierSelect || !clanRankCustomNameInput) {
      return;
    }
    var selectedKey = String(clanRankTierSelect.value || "clanLeader");
    var existingValue = clanRankExistingSelect && clanRankExistingSelect.value ? String(clanRankExistingSelect.value) : "";
    if (existingValue) {
      clanRankCustomNameInput.value = existingValue;
      return;
    }
    clanRankCustomNameInput.value = "";
  }

  function updateExistingCustomRankSelect() {
    if (!clanRankExistingSelect || !clanRankTierSelect) {
      return;
    }
    var selectedKey = String(clanRankTierSelect.value || "clanLeader");
    var ranks = getClanCustomRankNames()[selectedKey] || [];
    clearChildren(clanRankExistingSelect);
    var newOption = document.createElement("option");
    newOption.value = "";
    newOption.textContent = "Create New Custom Rank";
    clanRankExistingSelect.appendChild(newOption);
    ranks.forEach(function (rankName) {
      var option = document.createElement("option");
      option.value = rankName;
      option.textContent = rankName + " (Based On " + (defaultClanRankLabels[selectedKey] || "Member") + ")";
      clanRankExistingSelect.appendChild(option);
    });
    clanRankExistingSelect.value = "";
    syncSelectedCustomRankName();
  }

  function renderClanMembers(entries) {
    if (!clanMemberList) {
      return;
    }
    clearChildren(clanMemberList);
    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      var empty = document.createElement("div");
      empty.className = "quick-game-empty";
      empty.textContent = "No clan members found.";
      clanMemberList.appendChild(empty);
      return;
    }
    list.forEach(function (entry) {
      var row = document.createElement("div");
      row.className = "quick-game-row";

      var memberCell = document.createElement("div");
      memberCell.className = "quick-game-matchup";
      memberCell.appendChild(createProfileLink(entry && entry.username ? String(entry.username) : "Unknown"));

      var rankCell = document.createElement("div");
      rankCell.className = "quick-game-result";
      rankCell.textContent = entry && entry.rank ? String(entry.rank) : "Member";

      row.appendChild(memberCell);
      row.appendChild(rankCell);
      clanMemberList.appendChild(row);
    });
  }

  async function loadClanMembers() {
    try {
      var response = await fetch("/api/clan/members", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        renderClanMembers([]);
        if (clanMemberSelect) {
          clearChildren(clanMemberSelect);
        }
        setClanManagementStatus(data && data.error ? data.error : "Unable to load clan members.");
        return [];
      }

      var members = Array.isArray(data && data.members) ? data.members : [];
      if (clanMemberSelect) {
        clearChildren(clanMemberSelect);
        members.forEach(function (member) {
          var option = document.createElement("option");
          option.value = member && member.username ? String(member.username) : "";
          option.textContent = member && member.username ? String(member.username) : "Unknown";
          clanMemberSelect.appendChild(option);
        });
      }
      updateClanRankSelectLabels();
      renderClanMembers(members);
      return members;
    } catch (error) {
      renderClanMembers([]);
      if (clanMemberSelect) {
        clearChildren(clanMemberSelect);
      }
      setClanManagementStatus("Unable to reach the server.");
      return [];
    }
  }

  function renderClanInvitations(entries) {
    if (!clanInvitationsList) {
      return;
    }
    clearChildren(clanInvitationsList);
    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      var empty = document.createElement("div");
      empty.className = "quick-game-empty";
      empty.textContent = "No clan invitations.";
      clanInvitationsList.appendChild(empty);
      return;
    }

    list.forEach(function (entry) {
      var row = document.createElement("div");
      row.className = "quick-game-row";

      var info = document.createElement("div");
      info.className = "quick-game-matchup";
      var clanName = entry && entry.clanName ? String(entry.clanName) : "Unknown Clan";
      var clanAbbreviation = entry && entry.clanAbbreviation ? String(entry.clanAbbreviation) : "";
      var invitedBy = entry && entry.invitedBy ? String(entry.invitedBy) : "Unknown";
      info.textContent = clanAbbreviation ? clanName + " [" + clanAbbreviation + "] by " + invitedBy : clanName + " by " + invitedBy;

      var actions = document.createElement("div");
      actions.className = "quick-game-result";
      var acceptButton = document.createElement("button");
      acceptButton.type = "button";
      acceptButton.className = "clan-register-button primary";
      acceptButton.textContent = "Accept";
      acceptButton.addEventListener("click", async function () {
        acceptButton.disabled = true;
        setClanInvitationsStatus("Accepting invitation...");
        try {
          var response = await fetch("/api/clan/invitations/accept", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
              username: clanName
            })
          });
          var data = await response.json().catch(function () {
            return {};
          });
          if (!response.ok) {
            setClanInvitationsStatus(data && data.error ? data.error : "Unable to accept invitation.");
            return;
          }
          var updatedUser = data && data.user && data.user.username ? data.user : null;
          if (updatedUser) {
            setCurrentSessionUser(updatedUser);
            cacheSessionUser(updatedUser);
            showAccountView(updatedUser.username);
            populateProfile(updatedUser);
          }
          setClanInvitationsStatus("Invitation accepted.");
          loadClanInvitations();
        } catch (error) {
          setClanInvitationsStatus("Unable to reach the server.");
        } finally {
          acceptButton.disabled = false;
        }
      });
      actions.appendChild(acceptButton);

      row.appendChild(info);
      row.appendChild(actions);
      clanInvitationsList.appendChild(row);
    });
  }

  async function loadClanInvitations() {
    if (!clanInvitationsList) {
      return;
    }
    try {
      var response = await fetch("/api/clan/invitations", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        renderClanInvitations([]);
        setClanInvitationsStatus(data && data.error ? data.error : "Unable to load clan invitations.");
        return;
      }
      renderClanInvitations(data && data.invitations ? data.invitations : []);
    } catch (error) {
      renderClanInvitations([]);
      setClanInvitationsStatus("Unable to reach the server.");
    }
  }

  function formatDate(value) {
    if (!value) {
      return "Unknown";
    }
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Unknown";
    }
    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function formatDateTime(value) {
    if (!value) {
      return "Unknown";
    }
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Unknown";
    }
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatQuickGameDateTime(value) {
    if (!value) {
      return "Unknown";
    }
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Unknown";
    }
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  }

  function formatShortDateTime(value) {
    if (!value) {
      return "Unknown";
    }
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return "Unknown";
    }
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatCurrentLongDate() {
    return new Date().toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function formatInteger(value) {
    var number = Number(value);
    if (!Number.isFinite(number)) {
      return "0";
    }
    return Math.round(number).toLocaleString();
  }

  function formatSigned(value) {
    var number = Number(value);
    if (!Number.isFinite(number) || number === 0) {
      return "0";
    }
    return (number > 0 ? "+" : "") + Math.round(number);
  }

  function formatRole(value) {
    var label = String(value || "player").trim();
    if (!label) {
      return "Player";
    }
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function sanitizeClanRouteName(value) {
    return String(value || "")
      .trim()
      .slice(0, 35);
  }

  function sanitizeUsernameInput(value) {
    return String(value || "")
      .replace(/[^A-Za-z0-9_-]/g, "")
      .trim()
      .slice(0, 64);
  }

  function getCurrentActivityPageLabel() {
    var pathname = String(window.location.pathname || "").toLowerCase();
    var pageName = pathname.split("/").pop() || "index.html";
    var pageMap = {
      "index.html": "Comic Arena > Home",
      "pokemon": "Pokemon Arena > Home",
      "pokemon.html": "Pokemon Arena > Home",
      "profile.html": "Comic Arena > Profile",
      "clanprofile.html": "Comic Arena > Clan Profile",
      "selection.html": "Comic Arena > Selection",
      "ingame.html": "Comic Arena > In Game"
    };
    return pageMap[pageName] || "Comic Arena > " + pageName.replace(/\.html$/i, "").replace(/[-_]+/g, " ");
  }

  function isUserCurrentlyOnline(user) {
    var timestamp = user && user.profile && user.profile.activity
      ? user.profile.activity.lastOnlineAt
      : null;
    var lastOnlineAt = timestamp ? new Date(timestamp) : null;
    if (!lastOnlineAt || Number.isNaN(lastOnlineAt.getTime())) {
      return false;
    }
    return Date.now() - lastOnlineAt.getTime() <= 2 * 60 * 1000;
  }

  function getProfileCurrentPageLabel(user) {
    var isCurrentSessionProfile = Boolean(
      currentSessionUser &&
      currentSessionUser.username &&
      user &&
      user.username &&
      String(currentSessionUser.username).trim().toLowerCase() === String(user.username).trim().toLowerCase()
    );
    if (isCurrentSessionProfile) {
      return getCurrentActivityPageLabel();
    }
    return user && user.profile && user.profile.activity && user.profile.activity.currentPage
      ? user.profile.activity.currentPage
      : "Not available";
  }

  async function reportCurrentActivity() {
    if (!(currentSessionUser && currentSessionUser.username)) {
      return;
    }
    var currentPage = getCurrentActivityPageLabel();
    try {
      await fetch("/api/activity", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          currentPage: currentPage
        })
      });
      if (!currentSessionUser.profile) {
        currentSessionUser.profile = {};
      }
      if (!currentSessionUser.profile.activity) {
        currentSessionUser.profile.activity = {};
      }
      currentSessionUser.profile.activity.currentPage = currentPage;
      currentSessionUser.profile.activity.lastOnlineAt = new Date().toISOString();
    } catch (error) {}
  }

  function cacheSessionUser(user) {
    try {
      if (!user || !user.username) {
        localStorage.removeItem("comicUser");
        return;
      }
      localStorage.setItem("comicUser", JSON.stringify({
        username: user.username,
        avatarUrl: user.profile && user.profile.avatarUrl ? user.profile.avatarUrl : defaultProfileAvatar,
        clanAbbreviation: user.profile && user.profile.clan && user.profile.clan.abbreviation
          ? user.profile.clan.abbreviation
          : "",
        ladder: user.profile && user.profile.ladder ? user.profile.ladder : null,
        missions: user.profile && user.profile.missions
          ? user.profile.missions
          : {
              progress: {},
              unlockedCharacterIds: [],
            },
        backgrounds: user.profile && user.profile.backgrounds ? user.profile.backgrounds : {
          selectionUrl: "",
          ingameUrl: ""
        }
      }));
    } catch (error) {}
  }

  function formatRankNumber(index) {
    return String(index + 1).padStart(2, "0");
  }

  function formatListNumber(value) {
    var number = Number(value);
    if (!Number.isFinite(number)) {
      return "0";
    }
    return Math.round(number).toLocaleString();
  }

  function getProgressPercentFromLevelState(experienceIntoLevel, experienceForNextLevel, fallbackLevel) {
    var nextLevelCost = Math.max(0, Number(experienceForNextLevel) || 0);
    if (nextLevelCost > 0) {
      var progress = Math.max(0, Number(experienceIntoLevel) || 0);
      return Math.max(6, Math.min(100, Math.round((progress / nextLevelCost) * 100)));
    }
    var normalizedLevel = Math.max(1, Number(fallbackLevel) || 1);
    if (normalizedLevel >= 50) {
      return 100;
    }
    return Math.max(6, Math.min(100, Math.round((normalizedLevel / 50) * 100)));
  }

  function getPlayerLevelProgressPercent(level, experienceIntoLevel, experienceForNextLevel) {
    return getProgressPercentFromLevelState(experienceIntoLevel, experienceForNextLevel, level);
  }

  function getClanLevelProgressPercent(level, experienceIntoLevel, experienceForNextLevel) {
    return getProgressPercentFromLevelState(experienceIntoLevel, experienceForNextLevel, level);
  }

  function setProfileLevelMeterProgress(level, experienceIntoLevel, experienceForNextLevel) {
    setLevelMeterProgress(profileLevelMeter, level, experienceIntoLevel, experienceForNextLevel);
  }

  function setLevelMeterProgress(meterNode, level, experienceIntoLevel, experienceForNextLevel) {
    if (!meterNode) {
      return;
    }
    meterNode.style.setProperty(
      "--level-progress",
      getPlayerLevelProgressPercent(level, experienceIntoLevel, experienceForNextLevel) + "%"
    );
  }

  function getArenaProfileState(profile, arena) {
    if (arena === "pokemon") {
      return profile && profile.arenas && profile.arenas.pokemon
        ? profile.arenas.pokemon
        : {};
    }
    return profile || {};
  }

  function getProfileAvatarUrl(profile, arena) {
    if (!profile) {
      return defaultProfileAvatar;
    }
    if (arena === "pokemon") {
      var pokemonProfile = getArenaProfileState(profile, "pokemon");
      return pokemonProfile.avatarUrl || profile.avatarUrl || defaultProfileAvatar;
    }
    return profile.avatarUrl || defaultProfileAvatar;
  }

  function populateArenaLadder(arenaProfile, nodes) {
    var ladder = arenaProfile && arenaProfile.ladder ? arenaProfile.ladder : {};
    var wins = Number(ladder.wins) || 0;
    var losses = Number(ladder.losses) || 0;
    var totalGames = wins + losses;
    var winPercentage = totalGames > 0 ? ((wins / totalGames) * 100).toFixed(2) : "0.00";

    setText(nodes.level, formatInteger(ladder.level || 1));
    setLevelMeterProgress(
      nodes.levelMeter,
      ladder.level || 1,
      ladder.experienceIntoLevel,
      ladder.experienceForNextLevel
    );
    setText(nodes.rank, ladder.rank || "Academy Student");
    setText(nodes.experiencePoints, formatInteger(ladder.experiencePoints || 0) + " xp");
    setText(nodes.ladderRank, ladder.ladderRank ? "#" + formatInteger(ladder.ladderRank) : "Unranked");
    setText(nodes.wins, formatInteger(wins));
    setText(nodes.losses, formatInteger(losses));
    setText(nodes.winPercentage, winPercentage + " %");
    setText(nodes.streak, formatSigned(ladder.streak));
    setText(nodes.highestStreak, formatSigned(ladder.highestStreak));
    setText(nodes.highestLevel, "Level " + formatInteger(ladder.highestLevel || ladder.level || 1));
    setText(nodes.famePoints, formatInteger(ladder.famePoints));
  }

  function formatSignedListNumber(value) {
    var number = Number(value);
    if (!Number.isFinite(number) || number === 0) {
      return "0";
    }
    return (number > 0 ? "+" : "") + Math.round(number).toLocaleString();
  }

  function clearChildren(node) {
    if (!node) {
      return;
    }
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function sanitizeProfileRouteUsername(value) {
    return String(value || "").trim().slice(0, 64);
  }

  function buildProfileHref() {
    var pageArena = (document.body && document.body.dataset && document.body.dataset.pageArena) || "";
    return pageArena === "pokemon" ? "pokemon-profile.html" : "profile.html";
  }

  function buildClanProfileHref(clanName) {
    var safeClanName = sanitizeClanRouteName(clanName);
    return safeClanName ? "clanprofile.html?clan=" + encodeURIComponent(safeClanName) : "clanprofile.html";
  }

  function createProfileLink(username, className) {
    if (String(username || "").trim() === "Game Bot") {
      var label = document.createElement("span");
      if (className) {
        label.className = className;
      }
      label.textContent = "Game Bot";
      return label;
    }
    var safeUsername = sanitizeProfileRouteUsername(username);
    var link = document.createElement("a");
    link.href = buildProfileHref(safeUsername);
    if (className) {
      link.className = className;
    }
    link.textContent = username || "Unknown";
    if (safeUsername) {
      link.addEventListener("click", function () {
        try {
          sessionStorage.setItem(profileLookupStorageKey, safeUsername);
        } catch (error) {}
      });
    }
    return link;
  }

  function createClanProfileLink(clanName, className) {
    var safeClanName = sanitizeClanRouteName(clanName);
    var link = document.createElement("a");
    link.href = buildClanProfileHref(safeClanName);
    if (className) {
      link.className = className;
    }
    link.textContent = clanName || "Unknown";
    return link;
  }

  function renderGameHistoryList(listNode, user, games, emptyText, emptyId) {
    if (!listNode) {
      return;
    }

    clearChildren(listNode);

    if (!games.length) {
      var empty = document.createElement("div");
      empty.className = "quick-game-empty";
      if (emptyId) {
        empty.id = emptyId;
      }
      empty.textContent = emptyText;
      listNode.appendChild(empty);
      return;
    }

    games.forEach(function (game) {
      var row = document.createElement("div");
      row.className = "quick-game-row";

      var time = document.createElement("div");
      time.className = "quick-game-time";
      time.textContent = formatQuickGameDateTime(game && game.playedAt);

      var matchup = document.createElement("div");
      matchup.className = "quick-game-matchup";
      var opponent = game && game.opponentUsername ? String(game.opponentUsername) : "Unknown";
      var username = user && user.username ? String(user.username) : "Unknown";
      matchup.appendChild(createProfileLink(username));
      matchup.appendChild(document.createTextNode(" vs "));
      matchup.appendChild(createProfileLink(opponent));

      var result = document.createElement("div");
      result.className = "quick-game-result";
      var winner = game && game.winnerUsername ? String(game.winnerUsername) : "";
      if (winner) {
        result.appendChild(document.createTextNode("Winner "));
        result.appendChild(createProfileLink(winner));
      } else {
        result.textContent = "No winner";
      }

      row.appendChild(time);
      row.appendChild(matchup);
      row.appendChild(result);
      listNode.appendChild(row);
    });
  }

  function renderQuickGames(user) {
    var games = user && user.profile && Array.isArray(user.profile.recentQuickGames)
      ? user.profile.recentQuickGames
      : [];
    renderGameHistoryList(
      profileQuickGamesList,
      user,
      games,
      "No quick games in the last 24 hours.",
      "profile-quick-games-empty"
    );
  }

  function renderPrivateGames(user) {
    var games = user && user.profile && Array.isArray(user.profile.recentPrivateGames)
      ? user.profile.recentPrivateGames
      : [];
    renderGameHistoryList(
      profilePrivateGamesList,
      user,
      games,
      "No private games in the last 24 hours.",
      "profile-private-games-empty"
    );
  }

  function renderArenaLadderGames(user, arena, listNode, emptyText, emptyId) {
    if (!listNode) {
      return;
    }

    clearChildren(listNode);
    var arenaProfile = getArenaProfileState(user && user.profile ? user.profile : null, arena);
    var games = arenaProfile && Array.isArray(arenaProfile.recentLadderGames)
      ? arenaProfile.recentLadderGames
      : [];

    if (!games.length) {
      var empty = document.createElement("div");
      empty.className = "quick-game-empty";
      empty.id = emptyId;
      empty.textContent = emptyText;
      listNode.appendChild(empty);
      return;
    }

    games.forEach(function (game) {
      var row = document.createElement("div");
      row.className = "quick-game-row";

      var time = document.createElement("div");
      time.className = "quick-game-time";
      time.textContent = formatQuickGameDateTime(game && game.playedAt);

      var matchup = document.createElement("div");
      matchup.className = "quick-game-matchup";
      var opponent = game && game.opponentUsername ? String(game.opponentUsername) : "Unknown";
      var username = user && user.username ? String(user.username) : "Unknown";
      matchup.appendChild(createProfileLink(username));
      matchup.appendChild(document.createTextNode(" vs "));
      matchup.appendChild(createProfileLink(opponent));

      var result = document.createElement("div");
      result.className = "quick-game-result";
      var expDelta = Number(game && game.expDelta) || 0;
      var clanExpDelta = Math.max(0, Number(game && game.clanExpDelta) || 0);
      var winner = game && game.winnerUsername ? String(game.winnerUsername) : "";
      var outcome = winner === username ? "Won" : winner ? "Lost" : "No winner";
      var expText = (expDelta >= 0 ? "+" : "") + formatInteger(expDelta) + " EXP";
      if (winner) {
        result.appendChild(document.createTextNode(outcome + " | Winner "));
        result.appendChild(createProfileLink(winner));
        result.appendChild(document.createTextNode(" (" + expText + ")"));
      } else {
        result.textContent = outcome + " (" + expText + ")";
      }
      if (clanExpDelta > 0) {
        result.textContent += " | Clan +" + formatInteger(clanExpDelta) + " EXP";
      }

      row.appendChild(time);
      row.appendChild(matchup);
      row.appendChild(result);
      listNode.appendChild(row);
    });
  }

  function renderLadderGames(user) {
    renderArenaLadderGames(
      user,
      "comic",
      profileLadderGamesList,
      "No ladder games in the last 24 hours.",
      "profile-ladder-games-empty"
    );
  }

  function renderPokemonLadderGames(user) {
    renderArenaLadderGames(
      user,
      "pokemon",
      pokemonProfileLadderGamesList,
      "No Pokemon-Arena ladder games in the last 24 hours.",
      "pokemon-profile-ladder-games-empty"
    );
  }

  function setClanProfileStatus(message, state) {
    if (!clanProfileStatus) {
      return;
    }
    clanProfileStatus.textContent = message || "";
    if (state) {
      clanProfileStatus.dataset.state = state;
      return;
    }
    delete clanProfileStatus.dataset.state;
  }

  function renderClanProfileMembers(clan) {
    if (!clanProfileMemberList) {
      return;
    }
    clearChildren(clanProfileMemberList);
    var members = clan && Array.isArray(clan.members) ? clan.members : [];
    if (!members.length) {
      var empty = document.createElement("div");
      empty.className = "clan-profile-empty";
      empty.textContent = "No clan members found.";
      clanProfileMemberList.appendChild(empty);
      return;
    }

    var groups = {};
    members.forEach(function (member) {
      var rankLabel = member && member.rank ? String(member.rank) : "Member";
      if (!groups[rankLabel]) {
        groups[rankLabel] = [];
      }
      groups[rankLabel].push(member);
    });

    Object.keys(groups).forEach(function (rankLabel) {
      var group = document.createElement("section");
      group.className = "clan-profile-member-group";

      var heading = document.createElement("h3");
      heading.className = "clan-profile-member-rank";
      heading.textContent = rankLabel;

      var table = document.createElement("div");
      table.className = "clan-profile-member-table";

      var header = document.createElement("div");
      header.className = "clan-profile-member-row clan-profile-member-row-header";

      ["", "Username", "Joined date"].forEach(function (label) {
        var cell = document.createElement("div");
        cell.className = "clan-profile-member-cell";
        cell.textContent = label;
        header.appendChild(cell);
      });

      table.appendChild(header);

      groups[rankLabel].forEach(function (member) {
        var row = document.createElement("div");
        row.className = "clan-profile-member-row";

        var infoCell = document.createElement("div");
        infoCell.className = "clan-profile-member-card";

        var avatar = document.createElement("img");
        avatar.className = "clan-profile-member-avatar";
        avatar.src = member && member.avatarUrl ? member.avatarUrl : defaultProfileAvatar;
        avatar.alt = (member && member.username ? member.username : "Member") + " avatar";

        var meter = document.createElement("div");
        meter.className = "clan-profile-member-level";

        var fill = document.createElement("div");
        fill.className = "clan-profile-member-level-fill";
        var levelValue = Math.max(1, Number(member && member.level) || 1);
        fill.style.width = Math.max(10, Math.min(100, levelValue)) + "%";

        var score = document.createElement("div");
        score.className = "clan-profile-member-level-score";
        score.textContent = formatInteger(levelValue);

        meter.appendChild(fill);
        meter.appendChild(score);
        infoCell.appendChild(avatar);
        infoCell.appendChild(meter);

        var usernameCell = document.createElement("div");
        usernameCell.className = "clan-profile-member-cell";
        usernameCell.appendChild(createProfileLink(member && member.username ? member.username : "Unknown"));

        var joinedCell = document.createElement("div");
        joinedCell.className = "clan-profile-member-cell clan-profile-member-date";
        joinedCell.textContent = member && member.joinedAt ? formatDate(member.joinedAt) : "-";

        row.appendChild(infoCell);
        row.appendChild(usernameCell);
        row.appendChild(joinedCell);
        table.appendChild(row);
      });

      group.appendChild(heading);
      group.appendChild(table);
      clanProfileMemberList.appendChild(group);
    });
  }

  function populateClanProfile(clan) {
    if (
      !clanProfileName &&
      !clanProfileAbbreviation &&
      !clanProfileCreator &&
      !clanProfileMemberList
    ) {
      return;
    }

    if (!clan || !clan.name) {
      if (clanProfileAvatarImage) {
        clanProfileAvatarImage.src = defaultProfileAvatar;
      }
      if (clanProfileLevelFill) {
        clanProfileLevelFill.style.width = getClanLevelProgressPercent(1, 0, 1000) + "%";
      }
      setText(clanProfileName, "No clan selected");
      setText(clanProfileAbbreviation, "-");
      setText(clanProfileCreator, "-");
      setText(clanProfileRegisteredOn, "-");
      setText(clanProfileBiography, "No clan biography available.");
      setText(clanProfileLevel, "1");
      setText(clanProfileExperiencePoints, "0 xp");
      setText(clanProfileClanExperiencePoints, "0 xp");
      setText(clanProfileLadderRank, "Not Ranked");
      setText(clanProfileWins, "0");
      setText(clanProfileLosses, "0");
      setText(clanProfileWinPercentage, "0.00 %");
      renderClanProfileMembers(null);
      return;
    }

    var ladder = clan.ladder || {};
    if (clanProfileAvatarImage) {
      clanProfileAvatarImage.src = clan.avatarUrl || defaultProfileAvatar;
    }
    if (clanProfileLevelFill) {
      clanProfileLevelFill.style.width = getClanLevelProgressPercent(
        ladder.level || 1,
        ladder.experienceIntoLevel,
        ladder.experienceForNextLevel
      ) + "%";
    }
    setText(clanProfileName, clan.name);
    setText(clanProfileAbbreviation, clan.abbreviation || "-");
    setText(clanProfileCreator, clan.createdBy || "-");
    setText(clanProfileRegisteredOn, clan.createdAt ? formatDate(clan.createdAt) : "-");
    setText(clanProfileBiography, clan.bio || "No clan biography available.");
    setText(clanProfileLevel, formatInteger(ladder.level || 1));
    setText(clanProfileExperiencePoints, formatInteger(ladder.experiencePoints) + " xp");
    setText(clanProfileClanExperiencePoints, formatInteger(ladder.clanExperiencePoints || 0) + " xp");
    setText(clanProfileLadderRank, ladder.ladderRank ? "#" + formatInteger(ladder.ladderRank) : "Not Ranked");
    setText(clanProfileWins, formatInteger(ladder.wins));
    setText(clanProfileLosses, formatInteger(ladder.losses));
    setText(
      clanProfileWinPercentage,
      (Number.isFinite(Number(ladder.winPercentage)) ? Number(ladder.winPercentage).toFixed(2) : "0.00") + " %"
    );
    renderClanProfileMembers(clan);
  }

  async function fetchPublicClanProfile(clanName) {
    try {
      var response = await fetch("/api/clans/" + encodeURIComponent(clanName) + "/profile", {
        credentials: "same-origin",
        cache: "no-store"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        return {
          error: data && data.error ? data.error : "Unable to load clan."
        };
      }
      return {
        clan: data && data.clan ? data.clan : null
      };
    } catch (error) {
      return {
        error: "Unable to reach the server."
      };
    }
  }

  function renderClanRecruitmentList(entries) {
    if (!clanRecruitmentList) {
      return;
    }
    clearChildren(clanRecruitmentList);
    var list = Array.isArray(entries) ? entries : [];
    if (!list.length) {
      var empty = document.createElement("div");
      empty.className = "quick-game-empty";
      empty.textContent = "No active invitations.";
      clanRecruitmentList.appendChild(empty);
      return;
    }

    list.forEach(function (entry) {
      var row = document.createElement("div");
      row.className = "quick-game-row";

      var userCell = document.createElement("div");
      userCell.className = "quick-game-matchup";
      var username = entry && entry.username ? String(entry.username) : "Unknown";
      userCell.appendChild(createProfileLink(username));

      var timeCell = document.createElement("div");
      timeCell.className = "quick-game-result";
      timeCell.textContent = formatShortDateTime(entry && entry.invitedAt);

      row.appendChild(userCell);
      row.appendChild(timeCell);
      clanRecruitmentList.appendChild(row);
    });
  }

  async function loadClanRecruitmentList() {
    if (!clanRecruitmentList) {
      return;
    }
    try {
      var response = await fetch("/api/clan/recruitment", {
        credentials: "same-origin"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        renderClanRecruitmentList([]);
        setClanRecruitmentStatus(data && data.error ? data.error : "Unable to load invitations.");
        return;
      }
      renderClanRecruitmentList(data && data.invitations ? data.invitations : []);
    } catch (error) {
      renderClanRecruitmentList([]);
      setClanRecruitmentStatus("Unable to reach the server.");
    }
  }

  function renderSidebarBarList(container, entries, labelKey, maxValueOverride) {
    if (!container) {
      return;
    }
    clearChildren(container);
    var list = Array.isArray(entries) ? entries : [];
    list.forEach(function (entry, index) {
      var row = document.createElement("div");
      row.className = "ladder-row";

      var rank = document.createElement("div");
      rank.className = "ladder-rank";
      rank.textContent = formatRankNumber(index);

      var content = document.createElement("div");
      var name = document.createElement("div");
      name.className = "ladder-name";
      var label = entry && entry[labelKey] ? String(entry[labelKey]) : "Unknown";
      if (labelKey === "username") {
        name.appendChild(createProfileLink(label));
      } else if (labelKey === "clanName") {
        name.appendChild(createClanProfileLink(label));
      } else {
        name.textContent = label;
      }

      var bar = document.createElement("div");
      bar.className = "ladder-bar";

      var fill = document.createElement("div");
      fill.className = "ladder-fill";

      var topValue = Number(maxValueOverride);
      if (!Number.isFinite(topValue) || topValue <= 0) {
        topValue = list.length ? Math.max(Number(list[0].value) || 0, 1) : 1;
      }
      var currentValue = Math.max(Number(entry && entry.value) || 0, 0);
      var explicitProgressPercent = Number(entry && entry.progressPercent);
      if (Number.isFinite(explicitProgressPercent)) {
        fill.style.width = Math.max(6, Math.min(100, Math.round(explicitProgressPercent))) + "%";
      } else {
        fill.style.width = Math.max(6, Math.min(100, Math.round((currentValue / topValue) * 100))) + "%";
      }

      var score = document.createElement("div");
      score.className = "ladder-score";
      score.textContent = formatListNumber(currentValue);

      bar.appendChild(fill);
      bar.appendChild(score);
      content.appendChild(name);
      content.appendChild(bar);
      row.appendChild(rank);
      row.appendChild(content);
      container.appendChild(row);
    });
  }

  function renderSidebarStatList(container, entries, formatter, suffix) {
    if (!container) {
      return;
    }
    clearChildren(container);
    (Array.isArray(entries) ? entries : []).forEach(function (entry) {
      var item = document.createElement("li");
      var name = entry && entry.username ? String(entry.username) : "Unknown";
      var valueText = formatter(entry ? entry.value : 0);
      item.appendChild(createProfileLink(name));
      item.appendChild(document.createTextNode(" " + valueText + (suffix ? " " + suffix : "")));
      container.appendChild(item);
    });
  }

  async function loadSidebarLeaderboards() {
    if (
      !sidebarTopPlayerLevels &&
      !sidebarTopClanLevels &&
      !sidebarTopCurrentStreaks &&
      !sidebarTopWins &&
      !sidebarTopHighestStreaks &&
      !pokemonSidebarTopPlayerLevels &&
      !pokemonSidebarTopCurrentStreaks &&
      !pokemonSidebarTopWins &&
      !pokemonSidebarTopHighestStreaks
    ) {
      return;
    }

    try {
      var responses = await Promise.all([
        fetch("/api/leaderboards/sidebar", {
          credentials: "same-origin"
        }),
        fetch("/api/leaderboards/sidebar?arena=pokemon", {
          credentials: "same-origin"
        })
      ]);
      if (!responses[0].ok) {
        return;
      }
      var data = await responses[0].json().catch(function () {
        return {};
      });
      var pokemonData = responses[1] && responses[1].ok
        ? await responses[1].json().catch(function () {
          return {};
        })
        : {};
      sidebarLeaderboardsByArena.comic = data && data.leaderboards ? data.leaderboards : {};
      sidebarLeaderboardsByArena.pokemon = pokemonData && pokemonData.leaderboards ? pokemonData.leaderboards : {};
      renderActiveHomeLeaderboards();
    } catch (error) {}
  }

  function populateProfile(user) {
    if (
      !profileUsername &&
      !profileClanName &&
      !profileLevel &&
      !profileStatus &&
      !changeAvatarCurrentImage &&
      !clanPanelName &&
      !clanPanelRank
    ) {
      return;
    }

    if (!user || !user.username) {
      if (profileAvatarImage) {
        profileAvatarImage.src = defaultProfileAvatar;
      }
      if (changeAvatarCurrentImage) {
        changeAvatarCurrentImage.src = defaultProfileAvatar;
      }
      setText(profileUsername, "Guest");
      setText(profileSiteRank, "Visitor");
      setText(profilePosts, "0");
      setText(profileRegisteredOn, "Not registered");
      setText(profileClanName, "No clan");
      setText(profileClanAbbreviation, "-");
      setText(profileClanRank, "-");
      setText(profileClanJoinedOn, "-");
      applyProfileClanBadge(null);
      setText(profileLevel, "1");
      setProfileLevelMeterProgress(1, 0, 1000);
      setText(profileRank, "Academy Student");
      setText(profileExperiencePoints, "0 xp");
      setText(profileLadderRank, "Unranked");
      setText(profileWins, "0");
      setText(profileLosses, "0");
      setText(profileWinPercentage, "0.00 %");
      setText(profileStreak, "0");
      setText(profileHighestStreak, "0");
      setText(profileHighestLevel, "Level 1");
      setText(profileFamePoints, "0");
      populateArenaLadder({}, {
        level: pokemonProfileLevel,
        levelMeter: pokemonProfileLevelMeter,
        rank: pokemonProfileRank,
        experiencePoints: pokemonProfileExperiencePoints,
        ladderRank: pokemonProfileLadderRank,
        wins: pokemonProfileWins,
        losses: pokemonProfileLosses,
        winPercentage: pokemonProfileWinPercentage,
        streak: pokemonProfileStreak,
        highestStreak: pokemonProfileHighestStreak,
        highestLevel: pokemonProfileHighestLevel,
        famePoints: pokemonProfileFamePoints
      });
      setText(profileLadderGamesLast24, "0");
      if (profileStatus) {
        profileStatus.textContent = "offline";
        profileStatus.className = "status-offline";
      }
      setText(profileCurrentActivity, "Not available");
      setText(profileCurrentPage, "Not available");
      renderLadderGames(null);
      renderPokemonLadderGames(null);
      renderQuickGames(null);
      renderPrivateGames(null);
      if (clanPanelAvatar) {
        clanPanelAvatar.src = defaultProfileAvatar;
      }
      if (clanAvatarCurrentImage) {
        clanAvatarCurrentImage.src = defaultProfileAvatar;
      }
      setText(clanPanelName, "Clanless");
      setText(clanPanelRank, "None");
      updateClanPanelState(null);
      return;
    }

    var profile = user.profile || {};
    var ladder = profile.ladder || {};
    var pokemonArenaProfile = getArenaProfileState(profile, "pokemon");
    var clan = profile.clan || null;
    var wins = Number(ladder.wins) || 0;
    var losses = Number(ladder.losses) || 0;
    var totalGames = wins + losses;
    var winPercentage = totalGames > 0 ? ((wins / totalGames) * 100).toFixed(2) : "0.00";

    if (profileAvatarImage) {
      profileAvatarImage.src = getProfileAvatarUrl(profile, "comic");
    }
    if (changeAvatarCurrentImage) {
      changeAvatarCurrentImage.src = getProfileAvatarUrl(profile, "comic");
    }
    if (comicAvatarCurrentImage) {
      comicAvatarCurrentImage.src = getProfileAvatarUrl(profile, "comic");
    }
    if (pokemonAvatarCurrentImage) {
      pokemonAvatarCurrentImage.src = getProfileAvatarUrl(profile, "pokemon");
    }
    if (comicAvatarUrlInput) {
      var comicAvatarUrl = getProfileAvatarUrl(profile, "comic");
      comicAvatarUrlInput.value = comicAvatarUrl === defaultProfileAvatar ? "" : comicAvatarUrl;
    }
    if (pokemonAvatarUrlInput) {
      var pokemonAvatarUrl = getProfileAvatarUrl(profile, "pokemon");
      pokemonAvatarUrlInput.value = pokemonAvatarUrl === defaultProfileAvatar ? "" : pokemonAvatarUrl;
    }
    setText(profileUsername, user.username);
    setText(profileSiteRank, formatRole(user.role));
    setText(profilePosts, formatInteger(profile.posts));
    setText(profileRegisteredOn, formatDate(user.createdAt));

    if (clan && clan.name) {
      if (profileClanName) {
        clearChildren(profileClanName);
        profileClanName.appendChild(createClanProfileLink(clan.name));
      }
      setText(profileClanAbbreviation, clan.abbreviation || "-");
      setText(profileClanRank, getClanRankDisplayLabel(clan));
      setText(profileClanJoinedOn, clan.joinedAt ? formatDate(clan.joinedAt) : "-");
      applyProfileClanBadge(clan);
    } else {
      setText(profileClanName, "No clan");
      setText(profileClanAbbreviation, "-");
      setText(profileClanRank, "-");
      setText(profileClanJoinedOn, "-");
      applyProfileClanBadge(null);
    }
    setText(clanPanelName, clan && clan.name ? clan.name : "Clanless");
    setText(clanPanelRank, clan ? getClanRankDisplayLabel(clan) : "None");
    if (clanPanelAvatar) {
      clanPanelAvatar.src = clan && clan.avatarUrl ? clan.avatarUrl : defaultProfileAvatar;
    }
    if (clanAvatarCurrentImage) {
      clanAvatarCurrentImage.src = clan && clan.avatarUrl ? clan.avatarUrl : defaultProfileAvatar;
    }
    updateClanPanelState(clan);

    setText(profileLevel, formatInteger(ladder.level || 1));
    setProfileLevelMeterProgress(
      ladder.level || 1,
      ladder.experienceIntoLevel,
      ladder.experienceForNextLevel
    );
    setText(profileRank, ladder.rank || "Academy Student");
    setText(profileExperiencePoints, formatInteger(ladder.experiencePoints) + " xp");
    setText(profileLadderRank, ladder.ladderRank ? "#" + formatInteger(ladder.ladderRank) : "Unranked");
    setText(profileWins, formatInteger(wins));
    setText(profileLosses, formatInteger(losses));
    setText(profileWinPercentage, winPercentage + " %");
    setText(profileStreak, formatSigned(ladder.streak));
    setText(profileHighestStreak, formatSigned(ladder.highestStreak));
    setText(profileHighestLevel, "Level " + formatInteger(ladder.highestLevel || ladder.level || 1));
    setText(profileFamePoints, formatInteger(ladder.famePoints));
    populateArenaLadder(pokemonArenaProfile, {
      level: pokemonProfileLevel,
      levelMeter: pokemonProfileLevelMeter,
      rank: pokemonProfileRank,
      experiencePoints: pokemonProfileExperiencePoints,
      ladderRank: pokemonProfileLadderRank,
      wins: pokemonProfileWins,
      losses: pokemonProfileLosses,
      winPercentage: pokemonProfileWinPercentage,
      streak: pokemonProfileStreak,
      highestStreak: pokemonProfileHighestStreak,
      highestLevel: pokemonProfileHighestLevel,
      famePoints: pokemonProfileFamePoints
    });
    setText(
      profileLadderGamesLast24,
      formatInteger(
        Number.isFinite(Number(profile.recentLadderGamesCount24Hours))
          ? Number(profile.recentLadderGamesCount24Hours)
          : Array.isArray(profile.recentLadderGames)
            ? profile.recentLadderGames.length
            : 0
      )
    );
    var isOnline = isUserCurrentlyOnline(user);
    if (profileStatus) {
      profileStatus.textContent = isOnline ? "online" : "offline";
      profileStatus.className = isOnline ? "status-online" : "status-offline";
    }
    setText(
      profileCurrentActivity,
      formatDateTime(
        profile.activity && profile.activity.lastOnlineAt
          ? profile.activity.lastOnlineAt
          : user.createdAt
      )
    );
    setText(profileCurrentPage, getProfileCurrentPageLabel(user));
    renderLadderGames(user);
    renderPokemonLadderGames(user);
    renderQuickGames(user);
    renderPrivateGames(user);
  }

  async function fetchPublicProfile(username) {
    try {
      var response = await fetch("/api/users/" + encodeURIComponent(username) + "/profile", {
        credentials: "same-origin",
        cache: "no-store"
      });
      var data = await response.json().catch(function () {
        return {};
      });
      if (!response.ok) {
        return {
          error: data && data.error ? data.error : "Unable to load player."
        };
      }
      return {
        user: data && data.user ? data.user : null
      };
    } catch (error) {
      return {
        error: "Unable to reach the server."
      };
    }
  }

  // Full-body "BIB" renders for the Pokemon Arena "Latest Releases" strip,
  // used instead of the small square facePicture icon. Pre-cut to transparent
  // PNGs at build time (see assets/images/PokemonArena/BIB/cutout/) so they
  // read as floating character art rather than square photo cards. Not every
  // character has one yet (missing here just falls back to facePicture).
  function updateReleasePreview(arena, index, releaseItem, facePicture) {
    var group = getLatestReleaseGroup(arena);
    var image = group && group.faces ? group.faces[index] : null;
    var link = group && group.links ? group.links[index] : null;
    var label = group && group.labels ? group.labels[index] : null;
    var name = releaseItem && releaseItem.label ? String(releaseItem.label) : "";
    var url = facePicture ? String(facePicture) : "";
    var characterId = releaseItem && releaseItem.characterId ? String(releaseItem.characterId) : "";
    var character = findCatalogCharacterById(characterId);
    var rosterPage = arena === "pokemon"
      ? "pokemon-charactersandskills.html"
      : "charactersandskills.html";
    if (label) {
      label.textContent = name || "Latest Character";
    }
    if (link) {
      if (characterId) {
        link.href = rosterPage + "?characterId=" + encodeURIComponent(characterId);
        link.setAttribute("aria-label", "Open " + (name || "character") + " character page");
        link.title = "Open " + (name || "character") + " character page";
      } else {
        link.href = rosterPage;
        link.removeAttribute("aria-label");
        link.removeAttribute("title");
      }
    }
    if (!image) {
      return;
    }
    image.alt = name || "Latest character";
    if (url) {
      image.src = url;
      image.style.visibility = "visible";
      return;
    }
    image.removeAttribute("src");
    image.style.visibility = "hidden";
  }

  async function initializeReleaseInputs() {
    var releasesByArena = {
      comic: [],
      pokemon: []
    };
    try {
      var response = await fetch("/api/latest-releases", {
        credentials: "same-origin"
      });
      if (response.ok) {
        var data = await response.json().catch(function () {
          return {};
        });
        if (data && data.releasesByArena) {
          releasesByArena.comic = Array.isArray(data.releasesByArena.comic) ? data.releasesByArena.comic : [];
          releasesByArena.pokemon = Array.isArray(data.releasesByArena.pokemon) ? data.releasesByArena.pokemon : [];
        } else {
          releasesByArena.comic = Array.isArray(data && data.releases) ? data.releases : [];
          releasesByArena.pokemon = Array.isArray(data && data.pokemonReleases) ? data.pokemonReleases : [];
        }
      }
    } catch (error) {}

    Object.keys(releaseGroups).forEach(function (arena) {
      var releases = Array.isArray(releasesByArena[arena]) ? releasesByArena[arena] : [];
      releases.forEach(function (releaseItem, index) {
        // Every New Drops card shows the character's face picture (as Blaziken did), never the full-body
        // cutout: those sit small on a black square and don't match the other faces.
        var facePicture = releaseItem && releaseItem.facePicture ? releaseItem.facePicture : "";
        if (!facePicture && releaseItem && releaseItem.characterId) {
          var catalogCharacter = findCatalogCharacterById(String(releaseItem.characterId));
          facePicture = catalogCharacter && catalogCharacter.facePicture ? catalogCharacter.facePicture : "";
        }
        updateReleasePreview(arena, index, releaseItem, facePicture);
      });
      getLatestReleaseGroup(arena).faces.forEach(function (_, index) {
        if (!releases[index]) {
          updateReleasePreview(arena, index, null, "");
        }
      });
    });
  }

  async function fetchSessionUser() {
    try {
      var response = await fetch("/api/me", {
        credentials: "same-origin"
      });
      if (!response.ok) {
        return null;
      }
      var data = await response.json().catch(function () {
        return {};
      });
      return data && data.user && data.user.username ? data.user : null;
    } catch (error) {
      return null;
    }
  }

  var gen2StarterUiById = {
    cyndaquil: { name: "Cyndaquil", type: "Fire", number: "155", evolution: "Cyndaquil → Quilava → Typhlosion", description: "A quiet little companion with a fiery spirit. Every great adventure starts with a spark.", render: "/assets/images/PokemonArena/BIB/cyndaquil.png" },
    totodile: { name: "Totodile", type: "Water", number: "158", evolution: "Totodile → Croconaw → Feraligatr", description: "Curious, spirited, and always ready to jump in. Life with this little troublemaker is never dull.", render: "/assets/images/PokemonArena/BIB/totodile.png" },
    chikorita: { name: "Chikorita", type: "Grass", number: "152", evolution: "Chikorita → Bayleef → Meganium", description: "A gentle soul with a determined heart. A fresh start, and a friend to grow alongside.", render: "/assets/images/PokemonArena/BIB/chikorita.png" }
  };
  var gen2Saving = false;
  var gen2ClaimComplete = false;
  var gen2PreviousFocus = null;
  var gen2InertSiblings = [];
  var gen2Dialog = gen2StarterOverlay && gen2StarterOverlay.querySelector(".gen2-starter-dialog");

  function getGen2StarterChoice(user) {
    var missions = user && user.profile && user.profile.arenas && user.profile.arenas.pokemon
      ? user.profile.arenas.pokemon.missions : null;
    var choice = missions && missions.gen2StarterCharacterId
      ? String(missions.gen2StarterCharacterId).trim().toLowerCase() : "";
    return gen2StarterUiById[choice] ? choice : "";
  }

  function syncGen2StarterChoiceUi(user) {
    var needsChoice = Boolean(user && user.username && !getGen2StarterChoice(user));
    if (gen2StarterReopenButton) gen2StarterReopenButton.hidden = !needsChoice;
    if (!needsChoice && gen2StarterOverlay && !gen2Saving && !gen2ClaimComplete) closeGen2StarterChoice();
  }

  function showGen2StarterCase() {
    if (gen2Saving) return;
    var previous = selectedGen2StarterId;
    selectedGen2StarterId = "";
    gen2ClaimComplete = false;
    if (gen2Dialog) { gen2Dialog.removeAttribute("data-partner"); gen2Dialog.dataset.state = "choose"; }
    if (gen2ConfirmStatus) gen2ConfirmStatus.textContent = "";
    if (gen2StarterCaseView) gen2StarterCaseView.hidden = false;
    if (gen2StarterConfirmView) gen2StarterConfirmView.hidden = true;
    if (gen2StarterNoButton) gen2StarterNoButton.hidden = false;
    if (gen2StarterYesButton) gen2StarterYesButton.textContent = "Choose this partner";
    var target = Array.from(gen2StarterBallButtons).find(function (button) { return button.dataset.starterId === previous; }) || gen2StarterBallButtons[0];
    if (target && gen2StarterOverlay && !gen2StarterOverlay.hidden) target.focus({ preventScroll: true });
  }

  function openGen2StarterChoice() {
    if (!gen2StarterOverlay || getGen2StarterChoice(currentSessionUser) || !gen2StarterOverlay.hidden) return;
    gen2PreviousFocus = document.activeElement;
    gen2StarterOverlay.hidden = false;
    gen2InertSiblings = Array.from(document.body.children).filter(function (node) { return node !== gen2StarterOverlay && !node.inert; });
    gen2InertSiblings.forEach(function (node) { node.inert = true; });
    document.body.classList.add("gen2-starter-open");
    showGen2StarterCase();
    if (gen2Dialog) gen2Dialog.scrollTop = 0;
  }

  function closeGen2StarterChoice() {
    if (!gen2StarterOverlay || gen2Saving) return;
    var wasOpen = !gen2StarterOverlay.hidden;
    gen2StarterOverlay.hidden = true;
    gen2InertSiblings.forEach(function (node) { node.inert = false; });
    gen2InertSiblings = [];
    document.body.classList.remove("gen2-starter-open");
    if (wasOpen) {
      var target = gen2PreviousFocus && gen2PreviousFocus.isConnected && !gen2PreviousFocus.hidden && gen2PreviousFocus !== document.body ? gen2PreviousFocus : gen2StarterReopenButton;
      if (!target || target.hidden) target = document.querySelector('[data-play-arena="pokemon"]');
      if (target) target.focus({ preventScroll: true });
    }
  }

  function revealGen2Starter(starterId) {
    var starter = gen2StarterUiById[starterId];
    if (!starter || gen2Saving || !gen2StarterOverlay || gen2StarterOverlay.hidden) return;
    selectedGen2StarterId = starterId;
    gen2Dialog.dataset.partner = starterId;
    gen2Dialog.dataset.state = "preview";
    if (gen2RevealRender) { gen2RevealRender.src = starter.render; gen2RevealRender.alt = starter.name; }
    if (gen2RevealName) gen2RevealName.textContent = starter.name;
    document.getElementById("gen2-reveal-type").textContent = starter.type + " · NO. " + starter.number;
    document.getElementById("gen2-reveal-description").textContent = starter.description;
    document.getElementById("gen2-reveal-evolution").textContent = starter.evolution;
    document.getElementById("gen2-reveal-kicker").textContent = "MEET YOUR NEXT PARTNER";
    if (gen2ConfirmCopy) gen2ConfirmCopy.textContent = "Make " + starter.name + " your free first partner? This choice is permanent. The other two remain available for 500 unlock points each.";
    if (gen2ConfirmStatus) gen2ConfirmStatus.textContent = "";
    if (gen2StarterCaseView) gen2StarterCaseView.hidden = true;
    if (gen2StarterConfirmView) gen2StarterConfirmView.hidden = false;
    if (gen2StarterYesButton) gen2StarterYesButton.textContent = "Choose " + starter.name;
    gen2Dialog.scrollTop = 0;
    if (gen2StarterYesButton) gen2StarterYesButton.focus({ preventScroll: true });
  }

  async function confirmGen2StarterChoice() {
    if (gen2ClaimComplete) { closeGen2StarterChoice(); return; }
    var starter = gen2StarterUiById[selectedGen2StarterId];
    if (!starter || !gen2StarterYesButton || !gen2StarterNoButton || gen2Saving) return;
    gen2Saving = true;
    gen2StarterYesButton.disabled = true;
    gen2StarterNoButton.disabled = true;
    if (gen2StarterCloseButton) gen2StarterCloseButton.disabled = true;
    gen2Dialog.setAttribute("aria-busy", "true");
    gen2StarterYesButton.textContent = "Welcoming your partner…";
    if (gen2ConfirmStatus) gen2ConfirmStatus.textContent = "Saving your choice. Just a moment…";
    try {
      var response = await fetch("/api/profile/pokemon/gen2-starter", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ starterCharacterId: selectedGen2StarterId, confirmed: true })
      });
      var data = await response.json().catch(function () { return {}; });
      if (!response.ok) throw new Error(data.error || "Unable to save your starter choice.");
      if (!data.user || !data.user.username || getGen2StarterChoice(data.user) !== selectedGen2StarterId) throw new Error("We couldn't verify your saved choice. Please try again.");
      var updatedUser = data.user;
      gen2ClaimComplete = true;
      setCurrentSessionUser(updatedUser);
      cacheSessionUser(updatedUser);
      populateProfile(updatedUser);
      gen2Dialog.dataset.state = "success";
      document.getElementById("gen2-reveal-kicker").textContent = "YOUR ADVENTURE BEGINS";
      document.getElementById("gen2-reveal-description").textContent = starter.name + " is ready to join your team. Your first Johto adventure starts together.";
      if (gen2ConfirmCopy) gen2ConfirmCopy.textContent = "Your partner is unlocked and saved to your account. You'll find " + starter.name + " in character selection.";
      gen2StarterYesButton.textContent = "Let's begin →";
      gen2StarterNoButton.hidden = true;
      if (gen2ConfirmStatus) gen2ConfirmStatus.textContent = starter.name + " joined your team!";
    } catch (error) {
      if (gen2ConfirmStatus) gen2ConfirmStatus.textContent = error.message || "Unable to save your starter choice. Please try again.";
      gen2StarterYesButton.textContent = "Try again";
    } finally {
      gen2Saving = false;
      gen2StarterYesButton.disabled = false;
      gen2StarterNoButton.disabled = false;
      if (gen2StarterCloseButton) gen2StarterCloseButton.disabled = false;
      gen2Dialog.removeAttribute("aria-busy");
      gen2StarterYesButton.focus({ preventScroll: true });
    }
  }

  function setStatus(message, state) {
    if (!authStatus) {
      return;
    }
    authStatus.textContent = message || "";
    if (state) {
      authStatus.dataset.state = state;
      return;
    }
    delete authStatus.dataset.state;
  }

  function setAccountStatus(message, state) {
    accountStatus.textContent = message || "";
    if (state) {
      accountStatus.dataset.state = state;
      return;
    }
    delete accountStatus.dataset.state;
  }

  function showGuestView() {
    if (authTitle) {
      authTitle.textContent = "Account Access";
    }
    if (guestAuthView) {
      guestAuthView.hidden = false;
    }
    if (accountPanel) {
      accountPanel.hidden = true;
    }
    if (accountUsername) {
      accountUsername.textContent = "Player";
    }
    currentSessionUser = null;
    updateClanPanelNotification(null);
    setHiddenState(adminPanelSection, true);
    cacheSessionUser(null);
    setAccountStatus("");
    if (authForm) {
      authForm.reset();
    }
    isRegisterMode = false;
    setText(clanRegisterCreator, "Player");
    updateMode();
  }

  function showAccountView(username) {
    if (authTitle) {
      authTitle.textContent = "Account";
    }
    if (guestAuthView) {
      guestAuthView.hidden = true;
    }
    if (accountPanel) {
      accountPanel.hidden = false;
    }
    if (accountUsername) {
      accountUsername.textContent = username || "Player";
    }
    setStatus("");
    setAccountStatus("");
    setText(clanRegisterCreator, username || "Player");
    setHiddenState(
      adminPanelSection,
      !(currentSessionUser && String(currentSessionUser.role || "").trim().toLowerCase() === "admin")
    );
  }

  function setCurrentSessionUser(user) {
    currentSessionUser = user && user.username ? user : null;
    syncGen2StarterChoiceUi(currentSessionUser);
    if (currentSessionUser && !getGen2StarterChoice(currentSessionUser) && gen2StarterOverlay) {
      window.setTimeout(openGen2StarterChoice, 0);
    }
    updateClanPanelNotification(currentSessionUser);
    if (currentSessionUser) {
      reportCurrentActivity();
    }
  }

  if (gen2StarterReopenButton) {
    gen2StarterReopenButton.addEventListener("click", function () {
      // The starter-choice overlay only exists on the Pokemon home page. On
      // every other Pokemon page (Missions, Characters, account pages, etc.)
      // send the player there instead of silently doing nothing.
      if (!gen2StarterOverlay) {
        window.location.href = "/pokemon";
        return;
      }
      openGen2StarterChoice();
    });
  }
  if (gen2StarterCloseButton) {
    gen2StarterCloseButton.addEventListener("click", closeGen2StarterChoice);
  }
  if (gen2StarterNoButton) {
    gen2StarterNoButton.addEventListener("click", showGen2StarterCase);
  }
  if (gen2StarterYesButton) {
    gen2StarterYesButton.addEventListener("click", confirmGen2StarterChoice);
  }
  if (gen2StarterBallButtons && gen2StarterBallButtons.length) {
    gen2StarterBallButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var starterId = String(button.getAttribute("data-starter-id") || "").trim().toLowerCase();
        revealGen2Starter(starterId);
      });
    });
  }
  document.addEventListener("keydown", function (event) {
    if (!gen2StarterOverlay || gen2StarterOverlay.hidden) return;
    if (event.key === "Escape") { event.preventDefault(); closeGen2StarterChoice(); }
    if (event.key === "Tab") {
      var focusable = Array.from(gen2StarterOverlay.querySelectorAll('button:not(:disabled), [tabindex="0"]')).filter(function (node) { return node.getClientRects().length > 0; });
      if (!focusable.length) { event.preventDefault(); gen2Dialog.focus(); return; }
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  function updateMode() {
    if (!authForm || !authDescription || !authSubmit || !authToggle || !passwordInput || !confirmPasswordInput || !emailInput) {
      return;
    }
    if (isRegisterMode) {
      authTitle.textContent = "Register";
      authDescription.textContent = "Create an account to start playing.";
      authSubmit.textContent = "Register";
      authToggle.textContent = "Already registered? Login";
      passwordInput.autocomplete = "new-password";
      confirmPasswordInput.hidden = false;
      confirmPasswordInput.required = true;
      emailInput.hidden = false;
      emailInput.required = true;
      return;
    }

    authTitle.textContent = "Login";
    authDescription.textContent = "Sign in with your Comic-Arena account.";
    authSubmit.textContent = "Login";
    authToggle.textContent = "Need an account? Register";
    passwordInput.autocomplete = "current-password";
    confirmPasswordInput.hidden = true;
    confirmPasswordInput.required = false;
    confirmPasswordInput.value = "";
    emailInput.hidden = true;
    emailInput.required = false;
    emailInput.value = "";
  }

  function openClanRegisterModal() {
    if (!clanRegisterOverlay) {
      return;
    }
    if (clanRegisterCard && clanRegisterCard.hidden) {
      return;
    }
    clanRegisterOverlay.classList.add("visible");
    setText(clanRegisterDate, formatCurrentLongDate());
    setClanRegisterStatus("");
  }

  function closeClanRegisterModal() {
    if (!clanRegisterOverlay) {
      return;
    }
    clanRegisterOverlay.classList.remove("visible");
    setClanRegisterStatus("");
  }

  function openLeaveClanModal() {
    if (!leaveClanOverlay) {
      return;
    }
    if (leaveClanCard && leaveClanCard.hidden) {
      return;
    }
    leaveClanOverlay.classList.add("visible");
    setLeaveClanStatus("");
  }

  function closeLeaveClanModal() {
    if (!leaveClanOverlay) {
      return;
    }
    leaveClanOverlay.classList.remove("visible");
    setLeaveClanStatus("");
  }

  function openClanRecruitmentModal() {
    if (!clanRecruitmentOverlay) {
      return;
    }
    if (clanRecruitmentCard && clanRecruitmentCard.hidden) {
      return;
    }
    clanRecruitmentOverlay.classList.add("visible");
    setClanRecruitmentStatus("");
    loadClanRecruitmentList();
  }

  function closeClanRecruitmentModal() {
    if (!clanRecruitmentOverlay) {
      return;
    }
    clanRecruitmentOverlay.classList.remove("visible");
    setClanRecruitmentStatus("");
  }

  function openClanInfoModal() {
    if (!clanInfoOverlay) {
      return;
    }
    if (clanStylesCard && clanStylesCard.hidden) {
      return;
    }
    var clan = currentSessionUser && currentSessionUser.profile ? currentSessionUser.profile.clan : null;
    if (clanInfoNameInput) {
      clanInfoNameInput.value = clan && clan.name ? clan.name : "";
    }
    if (clanInfoAbbreviationInput) {
      clanInfoAbbreviationInput.value = clan && clan.abbreviation ? clan.abbreviation : "";
    }
    if (clanInfoBioInput) {
      clanInfoBioInput.value = clan && clan.bio ? clan.bio : "";
    }
    clanInfoOverlay.classList.add("visible");
    setClanInfoStatus("");
  }

  function closeClanInfoModal() {
    if (!clanInfoOverlay) {
      return;
    }
    clanInfoOverlay.classList.remove("visible");
    setClanInfoStatus("");
  }

  function openClanAvatarModal() {
    if (!clanAvatarOverlay) {
      return;
    }
    if (clanAvatarCard && clanAvatarCard.hidden) {
      return;
    }
    var clan = currentSessionUser && currentSessionUser.profile ? currentSessionUser.profile.clan : null;
    var avatarUrl = clan && clan.avatarUrl ? clan.avatarUrl : "";
    if (clanAvatarCurrentImage) {
      clanAvatarCurrentImage.src = avatarUrl || defaultProfileAvatar;
    }
    if (clanAvatarUrlInput) {
      clanAvatarUrlInput.value = avatarUrl;
    }
    clanAvatarOverlay.classList.add("visible");
    setClanAvatarStatus("");
  }

  function closeClanAvatarModal() {
    if (!clanAvatarOverlay) {
      return;
    }
    clanAvatarOverlay.classList.remove("visible");
    setClanAvatarStatus("");
  }

  function openClanInvitationsModal() {
    if (!clanInvitationsOverlay) {
      return;
    }
    clanInvitationsOverlay.classList.add("visible");
    setClanInvitationsStatus("");
    markClanInvitationsViewed(currentSessionUser);
    loadClanInvitations();
  }

  function closeClanInvitationsModal() {
    if (!clanInvitationsOverlay) {
      return;
    }
    clanInvitationsOverlay.classList.remove("visible");
    setClanInvitationsStatus("");
  }

  function openClanManagementModal() {
    if (!clanManagementOverlay) {
      return;
    }
    if (clanManagementCard && clanManagementCard.hidden) {
      return;
    }
    if (clanRankTierSelect) {
      clanRankTierSelect.value = "clanLeader";
    }
    updateClanRankSelectLabels();
    updateExistingCustomRankSelect();
    clanManagementOverlay.classList.add("visible");
    setClanManagementStatus("");
    loadClanMembers();
  }

  function closeClanManagementModal() {
    if (!clanManagementOverlay) {
      return;
    }
    clanManagementOverlay.classList.remove("visible");
    setClanManagementStatus("");
  }

  if (authToggle && authForm) {
    authToggle.addEventListener("click", function () {
      isRegisterMode = !isRegisterMode;
      setStatus("");
      authForm.reset();
      updateMode();
    });
  }

  if (authForm && authSubmit && authToggle && usernameInput && passwordInput && confirmPasswordInput && emailInput) {
    authForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      setStatus("");

      var username = String(usernameInput.value || "").trim();
      var password = String(passwordInput.value || "");

      if (!username || !password) {
        setStatus("Username and password are required.", "error");
        return;
      }

      var endpoint = "/api/login";
      var payload = {
        username: username,
        password: password
      };

      if (isRegisterMode) {
        var confirmPassword = String(confirmPasswordInput.value || "");
        var email = String(emailInput.value || "").trim();

        if (!email) {
          setStatus("Email is required.", "error");
          return;
        }

        if (password !== confirmPassword) {
          setStatus("Passwords do not match.", "error");
          return;
        }

        endpoint = "/api/register";
        payload.confirmPassword = confirmPassword;
        payload.email = email;
      }

      authSubmit.disabled = true;
      authToggle.disabled = true;

      try {
        var response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify(payload)
        });
        var data = await response.json().catch(function () {
          return {};
        });

        if (!response.ok) {
          setStatus(data.error || "Authentication failed.", "error");
          return;
        }

        var responseUser = data && data.user && data.user.username ? data.user : null;
        var usernameLabel = responseUser ? responseUser.username : username;
        setCurrentSessionUser(responseUser);
        cacheSessionUser(responseUser);
        showAccountView(usernameLabel);
        populateProfile(responseUser);
      } catch (error) {
        setStatus("Unable to reach the server.", "error");
      } finally {
        authSubmit.disabled = false;
        authToggle.disabled = false;
      }
    });
  }

  logoutButton.addEventListener("click", async function () {
    logoutButton.disabled = true;
    setAccountStatus("");

    try {
      var response = await fetch("/api/logout", {
        method: "POST",
        credentials: "same-origin"
      });

      if (!response.ok) {
        setAccountStatus("Logout failed.", "error");
        return;
      }

      showGuestView();
      setStatus("Logged out.", "success");
    } catch (error) {
      setAccountStatus("Unable to reach the server.", "error");
    } finally {
      logoutButton.disabled = false;
    }
  });

  if (viewProfileButton) {
    viewProfileButton.addEventListener("click", function () {
      window.location.href = buildProfileHref();
    });
  }

  if (changeAvatarButton) {
    changeAvatarButton.addEventListener("click", function () {
      if (changeAvatarForm) {
        changeAvatarForm.scrollIntoView({ behavior: "smooth", block: "center" });
        if (comicAvatarFileInput) {
          comicAvatarFileInput.focus();
        } else if (comicAvatarUrlInput) {
          comicAvatarUrlInput.focus();
        } else if (changeAvatarUrlInput) {
          changeAvatarUrlInput.focus();
        }
        return;
      }
      window.location.href = "changeavatar.html";
    });
  }

  wireAvatarPreview(changeAvatarFileInput, changeAvatarCurrentImage);
  wireAvatarPreview(comicAvatarFileInput, comicAvatarCurrentImage);
  wireAvatarPreview(pokemonAvatarFileInput, pokemonAvatarCurrentImage);

  if (clanPanelButton) {
    clanPanelButton.addEventListener("click", function () {
      var pageArena = (document.body && document.body.dataset && document.body.dataset.pageArena) || "";
      window.location.href = pageArena === "pokemon" ? "pokemon-clanpanel.html" : "clan%20panel.html";
    });
  }

  if (changeBackgroundsButton) {
    changeBackgroundsButton.addEventListener("click", function () {
      var pageArena = (document.body && document.body.dataset && document.body.dataset.pageArena) || "";
      window.location.href = pageArena === "pokemon" ? "pokemon-changebackgrounds.html" : "changebackgrounds.html";
    });
  }

  if (resetAccountButton) {
    resetAccountButton.addEventListener("click", function () {
      var pageArena = (document.body && document.body.dataset && document.body.dataset.pageArena) || "";
      window.location.href = pageArena === "pokemon" ? "pokemon-resetaccount.html" : "resetaccount.html";
    });
  }

  if (resetWinratesButton) {
    resetWinratesButton.addEventListener("click", function () {
      resetAdminWinrates();
    });
  }

  if (playerAccountSave) {
    playerAccountSave.addEventListener("click", function () {
      saveAdminUser();
    });
  }

  if (playerAccountClose) {
    playerAccountClose.addEventListener("click", function () {
      closePlayerAccountModal();
    });
  }

  if (playerAccountOverlay) {
    playerAccountOverlay.addEventListener("click", function (event) {
      if (event.target === playerAccountOverlay) {
        closePlayerAccountModal();
      }
    });
  }

  if (playerAccountsSearch) {
    playerAccountsSearch.addEventListener("input", function () {
      filterAndRenderPlayerAccounts();
    });
  }

  if (characterEditorSave) {
    characterEditorSave.addEventListener("click", function () {
      saveAdminCharacter();
    });
  }

  if (characterEditorExport) {
    characterEditorExport.addEventListener("click", function () {
      exportAdminCharacters();
    });
  }

  if (characterEditorSyncGithub) {
    characterEditorSyncGithub.addEventListener("click", function () {
      syncAdminCharactersToGithub();
    });
  }

  if (characterEditorClose) {
    characterEditorClose.addEventListener("click", function () {
      closeCharacterEditorModal();
    });
  }

  if (characterEditorOverlay) {
    characterEditorOverlay.addEventListener("click", function (event) {
      if (event.target === characterEditorOverlay) {
        closeCharacterEditorModal();
      }
    });
  }

  if (characterEditorSearch) {
    characterEditorSearch.addEventListener("input", function () {
      filterAndRenderAdminCharacters();
    });
  }

  if (characterEditorRole) {
    characterEditorRole.addEventListener("input", syncCharacterEditorRoleToJson);
  }

  if (characterEditorJson) {
    characterEditorJson.addEventListener("input", syncCharacterEditorRoleFromJson);
  }

  if (newsAdminForm) {
    newsAdminForm.addEventListener("submit", function (event) {
      event.preventDefault();
      saveNewsPost();
    });
  }

  if (newsResetButton) {
    newsResetButton.addEventListener("click", function () {
      resetNewsEditor();
    });
  }

  if (latestReleasesForm) {
    latestReleasesForm.addEventListener("submit", function (event) {
      event.preventDefault();
      saveAdminLatestReleases();
    });
  }

  if (latestReleasesArenaButtons.comic) {
    latestReleasesArenaButtons.comic.addEventListener("click", function () {
      setActiveLatestReleasesArena("comic");
      loadAdminLatestReleases();
    });
  }

  if (latestReleasesArenaButtons.pokemon) {
    latestReleasesArenaButtons.pokemon.addEventListener("click", function () {
      setActiveLatestReleasesArena("pokemon");
      loadAdminLatestReleases();
    });
  }

  if (latestReleasesResetButton) {
    latestReleasesResetButton.addEventListener("click", function () {
      loadAdminLatestReleases();
    });
  }

  if (maintenanceModeToggleButton) {
    maintenanceModeToggleButton.addEventListener("click", function () {
      toggleMaintenanceMode();
    });
  }

  if (newsPrevButton) {
    newsPrevButton.addEventListener("click", function () {
      showPreviousNewsPost();
    });
  }

  if (newsNextButton) {
    newsNextButton.addEventListener("click", function () {
      showNextNewsPost();
    });
  }

  if (clanRegisterOpen) {
    clanRegisterOpen.addEventListener("click", function () {
      openClanRegisterModal();
    });
  }

  if (clanRegisterCancel) {
    clanRegisterCancel.addEventListener("click", function () {
      closeClanRegisterModal();
    });
  }

  if (clanRegisterConfirm) {
    clanRegisterConfirm.addEventListener("click", async function () {
      var clanName = String(clanRegisterNameInput && clanRegisterNameInput.value ? clanRegisterNameInput.value : "").trim();
      var clanAbbreviation = String(clanRegisterAbbreviationInput && clanRegisterAbbreviationInput.value ? clanRegisterAbbreviationInput.value : "").trim();
      var clanBio = String(clanRegisterBioInput && clanRegisterBioInput.value ? clanRegisterBioInput.value : "").trim();

      if (!clanName || !clanAbbreviation) {
        setClanRegisterStatus("Clan name and abbreviation are required.");
        return;
      }

      clanRegisterConfirm.disabled = true;
      setClanRegisterStatus("Creating clan...");

      try {
        var response = await fetch("/api/clan/create", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            name: clanName,
            abbreviation: clanAbbreviation,
            bio: clanBio
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanRegisterStatus(data && data.error ? data.error : "Unable to create clan.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        closeClanRegisterModal();
      } catch (error) {
        setClanRegisterStatus("Unable to reach the server.");
      } finally {
        clanRegisterConfirm.disabled = false;
      }
    });
  }

  if (clanRegisterOverlay) {
    clanRegisterOverlay.addEventListener("click", function (event) {
      if (event.target === clanRegisterOverlay) {
        closeClanRegisterModal();
      }
    });
  }

  if (leaveClanOpen) {
    leaveClanOpen.addEventListener("click", function () {
      openLeaveClanModal();
    });
  }

  if (leaveClanCancel) {
    leaveClanCancel.addEventListener("click", function () {
      closeLeaveClanModal();
    });
  }

  if (leaveClanConfirm) {
    leaveClanConfirm.addEventListener("click", async function () {
      leaveClanConfirm.disabled = true;
      if (leaveClanCancel) {
        leaveClanCancel.disabled = true;
      }
      setLeaveClanStatus("Leaving clan...");

      try {
        var response = await fetch("/api/clan/leave", {
          method: "POST",
          credentials: "same-origin"
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setLeaveClanStatus(data && data.error ? data.error : "Unable to leave clan.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        closeLeaveClanModal();
      } catch (error) {
        setLeaveClanStatus("Unable to reach the server.");
      } finally {
        leaveClanConfirm.disabled = false;
        if (leaveClanCancel) {
          leaveClanCancel.disabled = false;
        }
      }
    });
  }

  if (leaveClanOverlay) {
    leaveClanOverlay.addEventListener("click", function (event) {
      if (event.target === leaveClanOverlay) {
        closeLeaveClanModal();
      }
    });
  }

  if (clanRecruitmentOpen) {
    clanRecruitmentOpen.addEventListener("click", function () {
      openClanRecruitmentModal();
    });
  }

  if (clanInfoOpen) {
    clanInfoOpen.addEventListener("click", function () {
      openClanInfoModal();
    });
  }

  if (clanAvatarOpen) {
    clanAvatarOpen.addEventListener("click", function () {
      openClanAvatarModal();
    });
  }

  if (clanInvitationsOpen) {
    clanInvitationsOpen.addEventListener("click", function () {
      openClanInvitationsModal();
    });
  }

  if (clanInvitationsClose) {
    clanInvitationsClose.addEventListener("click", function () {
      closeClanInvitationsModal();
    });
  }

  if (clanInvitationsOverlay) {
    clanInvitationsOverlay.addEventListener("click", function (event) {
      if (event.target === clanInvitationsOverlay) {
        closeClanInvitationsModal();
      }
    });
  }

  if (clanAvatarCancel) {
    clanAvatarCancel.addEventListener("click", function () {
      closeClanAvatarModal();
    });
  }

  if (clanAvatarOverlay) {
    clanAvatarOverlay.addEventListener("click", function (event) {
      if (event.target === clanAvatarOverlay) {
        closeClanAvatarModal();
      }
    });
  }

  if (clanAvatarSave) {
    clanAvatarSave.addEventListener("click", async function () {
      var avatarUrl = String(clanAvatarUrlInput && clanAvatarUrlInput.value ? clanAvatarUrlInput.value : "").trim();
      if (!avatarUrl) {
        setClanAvatarStatus("A direct image URL is required.", "error");
        return;
      }

      clanAvatarSave.disabled = true;
      if (clanAvatarCancel) {
        clanAvatarCancel.disabled = true;
      }
      setClanAvatarStatus("Saving clan avatar...", "");

      try {
        var response = await fetch("/api/clan/avatar", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            avatarUrl: avatarUrl
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanAvatarStatus(data && data.error ? data.error : "Unable to update clan avatar.", "error");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
          if (clanAvatarUrlInput) {
            clanAvatarUrlInput.value =
              updatedUser.profile && updatedUser.profile.clan && updatedUser.profile.clan.avatarUrl
                ? updatedUser.profile.clan.avatarUrl
                : avatarUrl;
          }
        }
        setClanAvatarStatus("Clan avatar updated.", "success");
      } catch (error) {
        setClanAvatarStatus("Unable to reach the server.", "error");
      } finally {
        clanAvatarSave.disabled = false;
        if (clanAvatarCancel) {
          clanAvatarCancel.disabled = false;
        }
      }
    });
  }

  if (clanManagementOpen) {
    clanManagementOpen.addEventListener("click", function () {
      openClanManagementModal();
    });
  }

  if (clanManagementCancel) {
    clanManagementCancel.addEventListener("click", function () {
      closeClanManagementModal();
    });
  }

  if (clanManagementOverlay) {
    clanManagementOverlay.addEventListener("click", function (event) {
      if (event.target === clanManagementOverlay) {
        closeClanManagementModal();
      }
    });
  }

  if (clanRankTierSelect) {
    clanRankTierSelect.addEventListener("change", function () {
      updateExistingCustomRankSelect();
    });
  }

  if (clanRankExistingSelect) {
    clanRankExistingSelect.addEventListener("change", function () {
      syncSelectedCustomRankName();
    });
  }

  if (clanRankCustomSave) {
    clanRankCustomSave.addEventListener("click", async function () {
      var selectedKey = String(clanRankTierSelect && clanRankTierSelect.value ? clanRankTierSelect.value : "").trim();
      var customName = String(clanRankCustomNameInput && clanRankCustomNameInput.value ? clanRankCustomNameInput.value : "").trim();
      var previousName = String(clanRankExistingSelect && clanRankExistingSelect.value ? clanRankExistingSelect.value : "").trim();
      if (!selectedKey || !customName) {
        setClanManagementStatus("Choose a rank tier and enter a custom name.");
        return;
      }

      clanRankCustomSave.disabled = true;
      if (clanManagementCancel) {
        clanManagementCancel.disabled = true;
      }
      setClanManagementStatus("Saving rank names...");

      try {
        var response = await fetch("/api/clan/ranks", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            rankKey: selectedKey,
            name: customName,
            previousName: previousName
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanManagementStatus(data && data.error ? data.error : "Unable to update clan ranks.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        updateClanRankSelectLabels();
        updateExistingCustomRankSelect();
        setClanManagementStatus("Custom rank name saved.");
      } catch (error) {
        setClanManagementStatus("Unable to reach the server.");
      } finally {
        clanRankCustomSave.disabled = false;
        if (clanManagementCancel) {
          clanManagementCancel.disabled = false;
        }
      }
    });
  }

  if (clanRankCustomDelete) {
    clanRankCustomDelete.addEventListener("click", async function () {
      var selectedKey = String(clanRankTierSelect && clanRankTierSelect.value ? clanRankTierSelect.value : "").trim();
      var existingName = String(clanRankExistingSelect && clanRankExistingSelect.value ? clanRankExistingSelect.value : "").trim();
      if (!selectedKey || !existingName) {
        setClanManagementStatus("Choose an existing custom rank to delete.");
        return;
      }

      clanRankCustomDelete.disabled = true;
      if (clanRankCustomSave) {
        clanRankCustomSave.disabled = true;
      }
      if (clanManagementCancel) {
        clanManagementCancel.disabled = true;
      }
      setClanManagementStatus("Deleting custom rank...");

      try {
        var response = await fetch("/api/clan/ranks/delete", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            rankKey: selectedKey,
            name: existingName
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanManagementStatus(data && data.error ? data.error : "Unable to delete custom rank.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        updateClanRankSelectLabels();
        updateExistingCustomRankSelect();
        await loadClanMembers();
        setClanManagementStatus("Custom rank deleted.");
      } catch (error) {
        setClanManagementStatus("Unable to reach the server.");
      } finally {
        clanRankCustomDelete.disabled = false;
        if (clanRankCustomSave) {
          clanRankCustomSave.disabled = false;
        }
        if (clanManagementCancel) {
          clanManagementCancel.disabled = false;
        }
      }
    });
  }

  if (clanMemberRankAssign) {
    clanMemberRankAssign.addEventListener("click", async function () {
      var username = String(clanMemberSelect && clanMemberSelect.value ? clanMemberSelect.value : "").trim();
      var selection = String(clanMemberRankSelect && clanMemberRankSelect.value ? clanMemberRankSelect.value : "").trim();
      var selectionParts = selection.split("|");
      var rankKey = selectionParts[0] || "";
      var customRankName = selectionParts[1] ? decodeURIComponent(selectionParts[1]) : "";

      if (!username || !rankKey) {
        setClanManagementStatus("Choose a member and a rank tier.");
        return;
      }

      clanMemberRankAssign.disabled = true;
      if (clanRankCustomSave) {
        clanRankCustomSave.disabled = true;
      }
      if (clanRankCustomDelete) {
        clanRankCustomDelete.disabled = true;
      }
      if (clanManagementCancel) {
        clanManagementCancel.disabled = true;
      }
      setClanManagementStatus("Assigning rank...");

      try {
        var response = await fetch("/api/clan/member-rank", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            username: username,
            rankKey: rankKey,
            customRankName: customRankName
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanManagementStatus(data && data.error ? data.error : "Unable to update member rank.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        updateClanRankSelectLabels();
        await loadClanMembers();
        setClanManagementStatus("Member rank updated.");
      } catch (error) {
        setClanManagementStatus("Unable to reach the server.");
      } finally {
        clanMemberRankAssign.disabled = false;
        if (clanRankCustomSave) {
          clanRankCustomSave.disabled = false;
        }
        if (clanRankCustomDelete) {
          clanRankCustomDelete.disabled = false;
        }
        if (clanManagementCancel) {
          clanManagementCancel.disabled = false;
        }
      }
    });
  }

  if (clanInfoCancel) {
    clanInfoCancel.addEventListener("click", function () {
      closeClanInfoModal();
    });
  }

  if (clanInfoOverlay) {
    clanInfoOverlay.addEventListener("click", function (event) {
      if (event.target === clanInfoOverlay) {
        closeClanInfoModal();
      }
    });
  }

  if (clanInfoSave) {
    clanInfoSave.addEventListener("click", async function () {
      var clanName = String(clanInfoNameInput && clanInfoNameInput.value ? clanInfoNameInput.value : "").trim();
      var clanAbbreviation = String(clanInfoAbbreviationInput && clanInfoAbbreviationInput.value ? clanInfoAbbreviationInput.value : "").trim();
      var clanBio = String(clanInfoBioInput && clanInfoBioInput.value ? clanInfoBioInput.value : "").trim();

      if (!clanName || !clanAbbreviation) {
        setClanInfoStatus("Clan name and abbreviation are required.");
        return;
      }

      clanInfoSave.disabled = true;
      if (clanInfoCancel) {
        clanInfoCancel.disabled = true;
      }
      setClanInfoStatus("Saving clan info...");

      try {
        var response = await fetch("/api/clan/update", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            name: clanName,
            abbreviation: clanAbbreviation,
            bio: clanBio
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanInfoStatus(data && data.error ? data.error : "Unable to update clan.");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          showAccountView(updatedUser.username);
          populateProfile(updatedUser);
        }
        closeClanInfoModal();
      } catch (error) {
        setClanInfoStatus("Unable to reach the server.");
      } finally {
        clanInfoSave.disabled = false;
        if (clanInfoCancel) {
          clanInfoCancel.disabled = false;
        }
      }
    });
  }

  if (clanRecruitmentCloseButton) {
    clanRecruitmentCloseButton.addEventListener("click", function () {
      closeClanRecruitmentModal();
    });
  }

  if (clanRecruitmentOverlay) {
    clanRecruitmentOverlay.addEventListener("click", function (event) {
      if (event.target === clanRecruitmentOverlay) {
        closeClanRecruitmentModal();
      }
    });
  }

  if (clanRecruitmentInviteButton) {
    clanRecruitmentInviteButton.addEventListener("click", async function () {
      var username = String(clanRecruitmentUsernameInput && clanRecruitmentUsernameInput.value ? clanRecruitmentUsernameInput.value : "").trim();
      if (!username) {
        setClanRecruitmentStatus("Enter a player username.");
        return;
      }

      clanRecruitmentInviteButton.disabled = true;
      if (clanRecruitmentRetractButton) {
        clanRecruitmentRetractButton.disabled = true;
      }
      setClanRecruitmentStatus("Sending invitation...");

      try {
        var response = await fetch("/api/clan/invite", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({ username: username })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanRecruitmentStatus(data && data.error ? data.error : "Unable to send invitation.");
          return;
        }
        setClanRecruitmentStatus("Invitation sent.");
        await loadClanRecruitmentList();
      } catch (error) {
        setClanRecruitmentStatus("Unable to reach the server.");
      } finally {
        clanRecruitmentInviteButton.disabled = false;
        if (clanRecruitmentRetractButton) {
          clanRecruitmentRetractButton.disabled = false;
        }
      }
    });
  }

  if (clanRecruitmentRetractButton) {
    clanRecruitmentRetractButton.addEventListener("click", async function () {
      var username = String(clanRecruitmentUsernameInput && clanRecruitmentUsernameInput.value ? clanRecruitmentUsernameInput.value : "").trim();
      if (!username) {
        setClanRecruitmentStatus("Enter a player username.");
        return;
      }

      clanRecruitmentRetractButton.disabled = true;
      if (clanRecruitmentInviteButton) {
        clanRecruitmentInviteButton.disabled = true;
      }
      setClanRecruitmentStatus("Retracting invitation...");

      try {
        var response = await fetch("/api/clan/invite/retract", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({ username: username })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setClanRecruitmentStatus(data && data.error ? data.error : "Unable to retract invitation.");
          return;
        }
        setClanRecruitmentStatus("Invitation retracted.");
        await loadClanRecruitmentList();
      } catch (error) {
        setClanRecruitmentStatus("Unable to reach the server.");
      } finally {
        clanRecruitmentRetractButton.disabled = false;
        if (clanRecruitmentInviteButton) {
          clanRecruitmentInviteButton.disabled = false;
        }
      }
    });
  }

  if (profileSearchInput) {
    profileSearchInput.addEventListener("input", function () {
      var sanitized = sanitizeUsernameInput(profileSearchInput.value);
      if (sanitized !== profileSearchInput.value) {
        profileSearchInput.value = sanitized;
      }
    });
  }

  if (profileSearchForm) {
    profileSearchForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var username = sanitizeUsernameInput(profileSearchInput ? profileSearchInput.value : "");
      if (profileSearchInput) {
        profileSearchInput.value = username;
      }
      if (!username) {
        setProfileSearchStatus("Enter a valid username.", "error");
        return;
      }

      setProfileSearchStatus("Searching...", "");
      var result = await fetchPublicProfile(username);
      if (result.error) {
        setProfileSearchStatus(result.error, "error");
        return;
      }

      populateProfile(result.user);
      setProfileSearchStatus("Loaded " + username + ".", "success");
    });
  }

  if (changeAvatarForm) {
    changeAvatarForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var avatarUpdates = comicAvatarUrlInput || pokemonAvatarUrlInput || comicAvatarFileInput || pokemonAvatarFileInput
        ? [
            {
              arena: "comic",
              fileInput: comicAvatarFileInput,
              urlInput: comicAvatarUrlInput
            },
            {
              arena: "pokemon",
              fileInput: pokemonAvatarFileInput,
              urlInput: pokemonAvatarUrlInput
            }
          ]
        : [
            {
              arena: "comic",
              fileInput: changeAvatarFileInput,
              urlInput: changeAvatarUrlInput
            }
          ];

      setChangeAvatarStatus("Saving avatars...", "");
      if (changeAvatarSubmit) {
        changeAvatarSubmit.disabled = true;
      }

      try {
        var updatedUser = null;
        for (var index = 0; index < avatarUpdates.length; index += 1) {
          var entry = avatarUpdates[index];
          var avatarValue = await resolveAvatarSubmissionValue(entry.fileInput, entry.urlInput);
          if (!String(avatarValue || "").trim()) {
            setChangeAvatarStatus("Choose an image file or paste a direct image URL.", "error");
            return;
          }
          var response = await fetch("/api/profile/avatar", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            credentials: "same-origin",
            body: JSON.stringify({
              avatarUrl: avatarValue,
              arena: entry.arena
            })
          });
          var data = await response.json().catch(function () {
            return {};
          });
          if (!response.ok) {
            setChangeAvatarStatus(data && data.error ? data.error : "Unable to update avatar.", "error");
            return;
          }
          updatedUser = data && data.user && data.user.username ? data.user : updatedUser;
        }
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          populateProfile(updatedUser);
          if (changeAvatarFileInput) {
            changeAvatarFileInput.value = "";
          }
          if (comicAvatarFileInput) {
            comicAvatarFileInput.value = "";
          }
          if (pokemonAvatarFileInput) {
            pokemonAvatarFileInput.value = "";
          }
          if (changeAvatarUrlInput) {
            changeAvatarUrlInput.value = updatedUser.profile && updatedUser.profile.avatarUrl
              ? updatedUser.profile.avatarUrl
              : "";
          }
        }
        setChangeAvatarStatus("Avatars updated.", "success");
      } catch (error) {
        setChangeAvatarStatus("Unable to reach the server.", "error");
      } finally {
        if (changeAvatarSubmit) {
          changeAvatarSubmit.disabled = false;
        }
      }
    });
  }

  if (changeBackgroundsForm) {
    changeBackgroundsForm.addEventListener("submit", async function (event) {
      event.preventDefault();
      var selectionUrl = String(selectionBackgroundUrlInput && selectionBackgroundUrlInput.value ? selectionBackgroundUrlInput.value : "").trim();
      var ingameUrl = String(ingameBackgroundUrlInput && ingameBackgroundUrlInput.value ? ingameBackgroundUrlInput.value : "").trim();

      setChangeBackgroundsStatus("Saving backgrounds...", "");
      if (changeBackgroundsSubmit) {
        changeBackgroundsSubmit.disabled = true;
      }

      try {
        var response = await fetch("/api/profile/backgrounds", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          credentials: "same-origin",
          body: JSON.stringify({
            selectionUrl: selectionUrl,
            ingameUrl: ingameUrl
          })
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setChangeBackgroundsStatus(data && data.error ? data.error : "Unable to update backgrounds.", "error");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          populateProfile(updatedUser);
          if (selectionBackgroundUrlInput) {
            selectionBackgroundUrlInput.value = updatedUser.profile && updatedUser.profile.backgrounds
              ? updatedUser.profile.backgrounds.selectionUrl || ""
              : "";
          }
          if (ingameBackgroundUrlInput) {
            ingameBackgroundUrlInput.value = updatedUser.profile && updatedUser.profile.backgrounds
              ? updatedUser.profile.backgrounds.ingameUrl || ""
              : "";
          }
        }
        setChangeBackgroundsStatus("Backgrounds updated.", "success");
      } catch (error) {
        setChangeBackgroundsStatus("Unable to reach the server.", "error");
      } finally {
        if (changeBackgroundsSubmit) {
          changeBackgroundsSubmit.disabled = false;
        }
      }
    });
  }

  if (resetAccountTrigger) {
    resetAccountTrigger.addEventListener("click", function () {
      if (resetAccountConfirm) {
        resetAccountConfirm.classList.add("visible");
      }
      setResetAccountStatus("");
    });
  }

  if (resetAccountCancelButton) {
    resetAccountCancelButton.addEventListener("click", function () {
      if (resetAccountConfirm) {
        resetAccountConfirm.classList.remove("visible");
      }
      setResetAccountStatus("");
    });
  }

  if (resetAccountConfirmButton) {
    resetAccountConfirmButton.addEventListener("click", async function () {
      setResetAccountStatus("Resetting account...", "");
      resetAccountConfirmButton.disabled = true;
      if (resetAccountCancelButton) {
        resetAccountCancelButton.disabled = true;
      }

      try {
        var response = await fetch("/api/profile/reset-account", {
          method: "POST",
          credentials: "same-origin"
        });
        var data = await response.json().catch(function () {
          return {};
        });
        if (!response.ok) {
          setResetAccountStatus(data && data.error ? data.error : "Unable to reset account.", "error");
          return;
        }
        var updatedUser = data && data.user && data.user.username ? data.user : null;
        if (updatedUser) {
          setCurrentSessionUser(updatedUser);
          cacheSessionUser(updatedUser);
          populateProfile(updatedUser);
        }
        if (resetAccountConfirm) {
          resetAccountConfirm.classList.remove("visible");
        }
        setResetAccountStatus("Account fields reset.", "success");
      } catch (error) {
        setResetAccountStatus("Unable to reach the server.", "error");
      } finally {
        resetAccountConfirmButton.disabled = false;
        if (resetAccountCancelButton) {
          resetAccountCancelButton.disabled = false;
        }
      }
    });
  }

  if (playArenaButtons && playArenaButtons.length) {
    playArenaButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var requested = button.getAttribute("data-play-arena");
        var arena = requested === "pokemon" || requested === "shattered" ? requested : "comic";
        // /pokemon-arena is the friendly, indexable URL for Pokemon Arena's
        // selection page (see server.js's POKEMON_ARENA_SELECTION_HTML) --
        // land there instead of the query-param form when already logged in.
        // Shattered TCG has its own accounts, so it needs no Comic-Arena login.
        var destination = arena === "shattered"
          ? "shattered-realms.html"
          : accountPanel.hidden
          ? "selection-login.html?arena=" + encodeURIComponent(arena)
          : arena === "pokemon"
          ? "pokemon-arena"
          : "selection.html?arena=" + encodeURIComponent(arena);
        var targetInnerWidth = 760;
        var targetInnerHeight = 580;
        var chromeWidth = Math.max(0, window.outerWidth - window.innerWidth);
        var chromeHeight = Math.max(0, window.outerHeight - window.innerHeight);
        var popupWidth = targetInnerWidth + chromeWidth;
        var popupHeight = targetInnerHeight + chromeHeight;
        var left = Math.max(0, Math.round((window.screen.width - popupWidth) / 2));
        var top = Math.max(0, Math.round((window.screen.height - popupHeight) / 2));
        var features = [
          "width=" + popupWidth,
          "height=" + popupHeight,
          "left=" + left,
          "top=" + top,
          "resizable=yes",
          "scrollbars=yes"
        ].join(",");
        var popup = window.open(destination, "comicArenaPlayNow", features);
        if (popup) {
          try {
            popup.resizeTo(popupWidth, popupHeight);
            popup.moveTo(left, top);
          } catch (error) {}
          popup.focus();
          return;
        }
        window.location.href = destination;
      });
    });
  }

  if (homeArenaSwitchButtons && homeArenaSwitchButtons.length) {
    homeArenaSwitchButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var targetArena = button.getAttribute("data-home-arena-switch");
        // Pokemon Arena is now its own ground-up page (see pokemon-home.html)
        // rather than a same-page toggle here -- send this button there
        // instead of just re-flavoring this Comic-Arena page in place.
        if (targetArena === "pokemon") {
          window.location.href = "/pokemon";
          return;
        }
        setActiveHomeArena(targetArena, true);
      });
    });
  }

  setActiveHomeArena(activeHomeArena, false);
  updateMode();
  initializeReleaseInputs();
  loadSidebarLeaderboards();
  loadAdminWinrates();
  setupTopTeams();
  loadAdminUsers();
  loadAdminCharacters();
  loadPublicNews();
  loadAdminNewsPosts();
  loadCharacterCatalog();
  setActiveLatestReleasesArena(activeLatestReleasesArena);
  loadAdminLatestReleases();
  loadMaintenanceMode();

  fetchSessionUser().then(function (user) {
    var isAdminOnlyPage = /(winrates|playeraccounts|newspost|charactereditor|editmission)\.html$/i.test(window.location.pathname || "");
    if (isAdminOnlyPage && !(user && String(user.role || "").trim().toLowerCase() === "admin")) {
      window.location.replace("index.html");
      return;
    }

    var localStarterPreview = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || "") &&
      new URLSearchParams(window.location.search || "").get("preview") === "gen2-starter";
    if (localStarterPreview && !user) {
      var previewUser = {
        username: "Local Preview",
        profile: {
          arenas: {
            pokemon: {
              missions: {
                gen2StarterCharacterId: null,
                gen2StarterSelectionVersion: 0,
                unlockedCharacterIds: [],
                unlockPoints: 500
              }
            }
          }
        }
      };
      setCurrentSessionUser(previewUser);
      showAccountView(previewUser.username);
      populateProfile(previewUser);
      return;
    }

    var safeRequestedClanName = sanitizeClanRouteName(requestedClanName);
    if (clanProfileName || clanProfileMemberList) {
      if (user && user.username) {
        setCurrentSessionUser(user);
        showAccountView(user.username);
        cacheSessionUser(user);
      } else {
        showGuestView();
      }

      var clanNameToLoad = safeRequestedClanName;
      if (!clanNameToLoad && user && user.profile && user.profile.clan && user.profile.clan.name) {
        clanNameToLoad = sanitizeClanRouteName(user.profile.clan.name);
      }

      if (!clanNameToLoad) {
        populateClanProfile(null);
        setClanProfileStatus("No clan selected.", "error");
        return;
      }

      fetchPublicClanProfile(clanNameToLoad).then(function (result) {
        if (result && result.clan && result.clan.name) {
          populateClanProfile(result.clan);
          setClanProfileStatus("");
          return;
        }
        populateClanProfile(null);
        setClanProfileStatus(result && result.error ? result.error : "Clan not found.", "error");
      });
      return;
    }

    var safeRequestedUsername = sanitizeProfileRouteUsername(requestedProfileUsername);
    if (safeRequestedUsername && (profileUsername || profileQuickGamesList)) {
      fetchPublicProfile(safeRequestedUsername).then(function (result) {
        if (user && user.username) {
          setCurrentSessionUser(user);
          showAccountView(user.username);
          cacheSessionUser(user);
        } else {
          showGuestView();
        }
        if (result && result.user && result.user.username) {
          populateProfile(result.user);
          if (profileSearchInput) {
            profileSearchInput.value = result.user.username;
          }
        } else if (result && result.error) {
          if (user && user.username) {
            populateProfile(user);
          } else {
            populateProfile(null);
          }
          if (profileSearchInput) {
            profileSearchInput.value = safeRequestedUsername;
          }
          setProfileSearchStatus(result.error, "error");
        } else if (user && user.username) {
          populateProfile(user);
          if (profileSearchInput) {
            profileSearchInput.value = safeRequestedUsername;
          }
          setProfileSearchStatus("Player not found.", "error");
        } else {
          populateProfile(null);
          if (profileSearchInput) {
            profileSearchInput.value = safeRequestedUsername;
          }
          setProfileSearchStatus("Player not found.", "error");
        }
        if (changeAvatarUrlInput) {
          changeAvatarUrlInput.value = user && user.profile && user.profile.avatarUrl
            ? user.profile.avatarUrl
            : "";
        }
        if (selectionBackgroundUrlInput) {
          selectionBackgroundUrlInput.value = user && user.profile && user.profile.backgrounds
            ? user.profile.backgrounds.selectionUrl || ""
            : "";
        }
        if (ingameBackgroundUrlInput) {
          ingameBackgroundUrlInput.value = user && user.profile && user.profile.backgrounds
            ? user.profile.backgrounds.ingameUrl || ""
            : "";
        }
      });
      return;
    }

    if (user && user.username) {
      setCurrentSessionUser(user);
      showAccountView(user.username);
      cacheSessionUser(user);
      populateProfile(user);
      if (changeAvatarUrlInput) {
        changeAvatarUrlInput.value = user.profile && user.profile.avatarUrl
          ? user.profile.avatarUrl
          : "";
      }
      if (selectionBackgroundUrlInput) {
        selectionBackgroundUrlInput.value = user.profile && user.profile.backgrounds
          ? user.profile.backgrounds.selectionUrl || ""
          : "";
      }
      if (ingameBackgroundUrlInput) {
        ingameBackgroundUrlInput.value = user.profile && user.profile.backgrounds
          ? user.profile.backgrounds.ingameUrl || ""
          : "";
      }
      return;
    }
    showGuestView();
    populateProfile(null);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && currentSessionUser && currentSessionUser.username) {
      reportCurrentActivity();
    }
  });

  window.addEventListener("focus", function () {
    if (currentSessionUser && currentSessionUser.username) {
      reportCurrentActivity();
    }
  });
}());
