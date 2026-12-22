const {Plugin, showMessage} = require("siyuan");

const DOCK_TYPE = "mobileMoreSidebar";

// 桌面端面板中的快速入口，仅渲染当前布局中真实存在的停靠项
const DESKTOP_DOCK_ENTRIES = [
    {type: "file", icon: "iconFiles", labelKey: "dockFile"},
    {type: "search", icon: "iconSearch", labelKey: "dockSearch"},
    {type: "outline", icon: "iconOutline", labelKey: "dockOutline"},
    {type: "bookmark", icon: "iconBookmark", labelKey: "dockBookmark"},
    {type: "tag", icon: "iconTag", labelKey: "dockTag"},
    {type: "backlink", icon: "iconLink", labelKey: "dockBacklink"},
    {type: "inbox", icon: "iconInbox", labelKey: "dockInbox"},
    {type: "graph", icon: "iconGraph", labelKey: "dockGraph"},
];

const escapeSelector = (value) => {
    if (window.CSS && typeof window.CSS.escape === "function") {
        return window.CSS.escape(value);
    }
    return String(value).replace(/([^\w-])/g, "\\$1");
};

module.exports = class MobileMoreSidebar extends Plugin {
    onload() {
        this.disposed = false;
        this.dockRegistration = null;
        this.dockElement = null;
        this.clickHandler = null;
        this.nodeMap = new WeakMap();
        this.forwarding = false;
        this.renderRetry = 0;
        this.renderTimer = 0;
        try {
            this.addCommand({
                langKey: "openMoreSidebar",
                hotkey: "",
                callback: () => {
                    if (!this.disposed) {
                        this.openDockPanel();
                    }
                },
            });
        } catch (error) {
            console.error("[mobile-more-sidebar] addCommand failed", error);
        }
    }

    onLayoutReady() {
        if (this.disposed || this.dockRegistration) {
            return;
        }
        this.dockRegistration = this.addDock({
            id: DOCK_TYPE,
            type: DOCK_TYPE,
            data: null,
            config: {
                position: "RightTop",
                size: {width: 0, height: 0},
                icon: "iconAtom",
                title: this.i18n.dockTitle,
                hotkey: "",
                index: 1000,
            },
            init: (dock) => {
                if (this.disposed) {
                    return;
                }
                this.dockElement = dock.element;
                this.clickHandler = (event) => this.handleClick(event);
                this.dockElement.addEventListener("click", this.clickHandler);
                this.render();
            },
            update: () => {
                this.render();
            },
            destroy: () => {
                this.cleanup();
            },
        });
    }

    getDockType() {
        return this.name + DOCK_TYPE;
    }

    getDesktopDockItem(type) {
        if (!type) {
            return null;
        }
        return document.querySelector(`.dock .dock__item[data-type="${escapeSelector(type)}"]`);
    }

    openDockPanel() {
        if (this.disposed) {
            return;
        }
        const dockType = this.getDockType();
        const mobileTab = document.querySelector(`[data-type="sidebar-${escapeSelector(dockType)}-tab"]`);
        if (mobileTab) {
            const sidePanel = mobileTab.closest(".side-panel");
            if (!sidePanel) {
                showMessage(this.i18n.msgUnavailable);
                return;
            }
            sidePanel.style.transform = "translateX(0px)";
            sidePanel.firstElementChild.dispatchEvent(new CustomEvent("click", {detail: dockType}));
            return;
        }
        const dockItem = this.getDesktopDockItem(dockType);
        if (!dockItem) {
            showMessage(this.i18n.msgUnavailable);
            return;
        }
        if (!dockItem.classList.contains("dock__item--active")) {
            this.triggerClick(dockItem);
        }
    }

    openDesktopDock(type) {
        const dockItem = this.getDesktopDockItem(type);
        if (!dockItem) {
            showMessage(this.i18n.msgUnsupported);
            return;
        }
        if (dockItem.classList.contains("dock__item--active")) {
            return;
        }
        this.triggerClick(dockItem);
    }

    render() {
        const container = this.dockElement;
        if (!container || this.disposed) {
            return;
        }
        const menuElement = document.getElementById("menu");
        const groupsElement = menuElement ? menuElement.querySelector(".mobile-main-menu__groups") : null;
        if (!groupsElement) {
            if (document.getElementById("sidebar") && this.renderRetry < 5) {
                this.renderRetry++;
                this.renderTimer = window.setTimeout(() => {
                    this.renderTimer = 0;
                    this.render();
                }, 300 * this.renderRetry);
                this.renderEmpty(container, this.i18n.msgLoading);
                return;
            }
            this.renderDesktopEntries(container);
            return;
        }
        this.renderRetry = 0;
        const clone = groupsElement.cloneNode(true);
        this.nodeMap = new WeakMap();
        this.linkNodes(groupsElement, clone);
        clone.classList.remove("mobile-main-menu__groups--bazaar");
        clone.querySelectorAll('[data-type="menu-search-empty"]').forEach((node) => node.remove());
        clone.querySelectorAll(".mobile-setting-menu__result").forEach((node) => node.remove());
        clone.querySelectorAll(".config-search-hidden").forEach((node) => {
            if (!node.matches('[data-menu-search-only="true"]')) {
                node.classList.remove("config-search-hidden");
            }
        });
        clone.querySelectorAll('[data-menu-search-only="true"]').forEach((node) => node.classList.add("config-search-hidden"));
        const root = document.createElement("div");
        root.className = "b3-menu b3-menu--fullscreen mobile-more-sidebar__menu";
        root.appendChild(clone);
        container.innerHTML = "";
        container.appendChild(root);
    }

    renderDesktopEntries(container) {
        const entries = DESKTOP_DOCK_ENTRIES.filter((entry) => this.getDesktopDockItem(entry.type));
        container.innerHTML = "";
        if (entries.length === 0) {
            this.renderEmpty(container, this.i18n.msgUnavailable);
            return;
        }
        const root = document.createElement("div");
        root.className = "b3-menu mobile-more-sidebar__menu mobile-more-sidebar__menu--desktop";
        const list = document.createElement("div");
        list.className = "b3-menu__items";
        entries.forEach((entry) => {
            const item = document.createElement("div");
            item.className = "b3-menu__item";
            item.setAttribute("data-desktop-dock", entry.type);
            const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
            icon.setAttribute("class", "b3-menu__icon");
            const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
            use.setAttribute("href", `#${entry.icon}`);
            use.setAttribute("xlink:href", `#${entry.icon}`);
            icon.appendChild(use);
            const label = document.createElement("span");
            label.className = "b3-menu__label";
            label.textContent = this.i18n[entry.labelKey] || entry.labelKey;
            item.appendChild(icon);
            item.appendChild(label);
            list.appendChild(item);
        });
        root.appendChild(list);
        container.appendChild(root);
    }

    linkNodes(original, copy) {
        if (!(original instanceof Element) || !(copy instanceof Element)) {
            return;
        }
        this.nodeMap.set(copy, original);
        const originalChildren = original.children;
        const copyChildren = copy.children;
        const length = Math.min(originalChildren.length, copyChildren.length);
        for (let i = 0; i < length; i++) {
            this.linkNodes(originalChildren[i], copyChildren[i]);
        }
    }

    renderEmpty(container, message) {
        container.innerHTML = "";
        const empty = document.createElement("div");
        empty.className = "mobile-more-sidebar__empty";
        empty.textContent = message;
        container.appendChild(empty);
    }

    handleClick(event) {
        if (this.disposed) {
            return;
        }
        const target = event.target instanceof Element ? event.target : null;
        const container = this.dockElement;
        if (!target || !container || !container.contains(target)) {
            return;
        }
        const toggle = target.closest('[data-type="toggle-menu-group"]');
        if (toggle) {
            event.preventDefault();
            event.stopPropagation();
            this.toggleGroup(toggle);
            return;
        }
        const desktopDock = target.closest("[data-desktop-dock]");
        if (desktopDock) {
            event.preventDefault();
            event.stopPropagation();
            this.openDesktopDock(desktopDock.getAttribute("data-desktop-dock"));
            return;
        }
        const actionable = target.closest(".b3-menu__item, .b3-button, a");
        if (!actionable) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.forwardClick(actionable);
    }

    triggerClick(element) {
        if (!element) {
            return;
        }
        if (typeof element.click === "function") {
            element.click();
        } else {
            element.dispatchEvent(new MouseEvent("click", {bubbles: true, cancelable: true, view: window}));
        }
    }

    forwardClick(actionable) {
        if (this.forwarding) {
            return;
        }
        const original = this.nodeMap.get(actionable);
        if (!original) {
            return;
        }
        this.forwarding = true;
        try {
            this.triggerClick(original);
        } catch (error) {
            console.error("[mobile-more-sidebar]", error);
            showMessage(this.i18n.msgFailed);
        } finally {
            this.forwarding = false;
        }
    }

    toggleGroup(button) {
        const group = button.closest("[data-menu-group]");
        if (!group) {
            return;
        }
        const items = group.querySelector(":scope > .b3-menu__group-items");
        if (!items) {
            return;
        }
        const currentlyCollapsed = items.classList.contains("fn__none");
        const nextCollapsed = !currentlyCollapsed;
        items.classList.toggle("fn__none", nextCollapsed);
        button.setAttribute("aria-expanded", String(!nextCollapsed));
        const use = button.querySelector("use");
        if (use) {
            const href = nextCollapsed ? "#iconRight" : "#iconDown";
            use.setAttribute("href", href);
            use.setAttribute("xlink:href", href);
        }
        const title = group.querySelector(".b3-menu__group-title > span");
        const languages = (window.siyuan && window.siyuan.languages) || {};
        const label = languages[nextCollapsed ? "expand" : "collapse"] || (nextCollapsed ? "Expand" : "Collapse");
        button.setAttribute("aria-label", `${label} - ${title ? title.textContent : ""}`);
    }

    cleanup() {
        if (this.renderTimer) {
            window.clearTimeout(this.renderTimer);
            this.renderTimer = 0;
        }
        if (this.dockElement) {
            if (this.clickHandler) {
                this.dockElement.removeEventListener("click", this.clickHandler);
            }
            this.dockElement.innerHTML = "";
        }
        this.clickHandler = null;
        this.dockElement = null;
        this.nodeMap = new WeakMap();
    }

    onunload() {
        this.disposed = true;
        this.cleanup();
        this.dockRegistration = null;
    }
};
