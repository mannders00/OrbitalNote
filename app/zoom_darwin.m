//go:build darwin && !ios && !server

#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

void orgWorkspaceInputDefaults(void) {
    // Application-domain preferences: do not change the user's system defaults.
    NSUserDefaults *defaults = [NSUserDefaults standardUserDefaults];
    for (NSString *key in @[@"ApplePressAndHoldEnabled", @"NSAutomaticSpellingCorrectionEnabled", @"NSAutomaticTextCompletionEnabled", @"NSAutomaticQuoteSubstitutionEnabled", @"NSAutomaticDashSubstitutionEnabled", @"NSAutomaticPeriodSubstitutionEnabled"]) {
        [defaults setBool:NO forKey:key];
    }
}

static WKWebView *findWebView(NSView *view) {
    if ([view isKindOfClass:[WKWebView class]]) return (WKWebView *)view;
    for (NSView *child in view.subviews) {
        WKWebView *webView = findWebView(child);
        if (webView) return webView;
    }
    return nil;
}

static char controlsHeightKey;

static void alignWindowControls(NSWindow *window, CGFloat height) {
    if (window.miniaturized || (window.styleMask & NSWindowStyleMaskFullScreen)) return;

    NSButton *close = [window standardWindowButton:NSWindowCloseButton];
    NSButton *minimize = [window standardWindowButton:NSWindowMiniaturizeButton];
    NSButton *zoom = [window standardWindowButton:NSWindowZoomButton];
    NSView *bar = close.superview, *container = bar.superview;
    if (!container || minimize.superview != bar || zoom.superview != bar) return;

    // Keep the buttons in AppKit's title bar so hover, hit testing and the
    // green button's window-management menu still use their native behavior.
    NSRect frame = container.frame;
    if (frame.size.height != height) {
        frame.origin.y = NSMaxY(frame) - height;
        frame.size.height = height;
        container.frame = frame;
        [container layoutSubtreeIfNeeded];
    }
    NSRect group = NSUnionRect(NSUnionRect(close.frame, minimize.frame), zoom.frame);
    NSRect content = [bar convertRect:window.contentView.bounds fromView:window.contentView];
    CGFloat centerY = bar.isFlipped ? NSMinY(content) + height / 2 : NSMaxY(content) - height / 2;
    // Snap the target, not the delta. Rounding a half-point delta on each
    // window update alternates between +1 and -1 for odd title-bar heights.
    NSPoint target = [bar convertPointToBacking:NSMakePoint(
        NSMinX(content) + 43 - NSWidth(group) / 2, centerY - NSHeight(group) / 2)];
    target = [bar convertPointFromBacking:NSMakePoint(round(target.x), round(target.y))];
    CGFloat dx = target.x - NSMinX(group);
    CGFloat dy = target.y - NSMinY(group);
    if (dx == 0 && dy == 0) return;
    for (NSButton *button in @[close, minimize, zoom]) {
        NSPoint origin = button.frame.origin;
        origin.x += dx;
        origin.y += dy;
        [button setFrameOrigin:origin];
    }
}

// AppKit can lay out the title bar again without resizing the web view.
// Reconcile after native updates, writing frames only when they moved.
@interface OrgWindowControls : NSObject
@end
@implementation OrgWindowControls
+ (void)windowUpdated:(NSNotification *)notification {
    NSWindow *window = notification.object;
    NSNumber *height = objc_getAssociatedObject(window, &controlsHeightKey);
    if (height) alignWindowControls(window, height.doubleValue);
}
@end

void orgCenterWindowControls(void *nativeWindow, double cssHeight) {
    NSWindow *window = (NSWindow *)nativeWindow;
    CGFloat height = cssHeight * findWebView(window.contentView).pageZoom;
    if (!isfinite(height) || height < 16 || height > 256) return;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        [[NSNotificationCenter defaultCenter] addObserver:[OrgWindowControls class]
            selector:@selector(windowUpdated:) name:NSWindowDidUpdateNotification object:nil];
    });
    objc_setAssociatedObject(window, &controlsHeightKey, @(height), OBJC_ASSOCIATION_RETAIN_NONATOMIC);
    alignWindowControls(window, height);
}

void orgWorkspaceZoom(void *nativeWindow, int direction) {
    NSWindow *window = (NSWindow *)nativeWindow;
    WKWebView *webView = findWebView(window.contentView);
    if (!webView) return;
    // Page zoom changes the layout viewport, including viewport units and
    // responsive breakpoints, rather than magnifying it beyond the window.
    webView.magnification = 1.0;
    double zoom = direction == 0 ? 1.0 : webView.pageZoom + direction * 0.1;
    webView.pageZoom = fmin(3.0, fmax(0.5, zoom));
    // AppKit's title-bar controls stay the same size when web content zooms.
    NSString *script = [NSString stringWithFormat:@"document.documentElement.style.setProperty('--mac-page-zoom', '%f')", webView.pageZoom];
    [webView evaluateJavaScript:script completionHandler:nil];
}
