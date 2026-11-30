//go:build darwin && !ios && !server

#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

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

void orgCenterWindowControls(void *nativeWindow, double cssHeight) {
    NSWindow *window = (NSWindow *)nativeWindow;
    if (window.styleMask & NSWindowStyleMaskFullScreen) return;
    WKWebView *webView = findWebView(window.contentView);
    CGFloat height = cssHeight * webView.pageZoom;
    if (!isfinite(height) || height < 16 || height > 256) return;

    NSButton *close = [window standardWindowButton:NSWindowCloseButton];
    NSButton *minimize = [window standardWindowButton:NSWindowMiniaturizeButton];
    NSButton *zoom = [window standardWindowButton:NSWindowZoomButton];
    NSView *bar = close.superview, *container = bar.superview;
    if (!container || minimize.superview != bar || zoom.superview != bar) return;

    // Keep the buttons in AppKit's title bar so hover, hit testing and the
    // green button's window-management menu still use their native behavior.
    NSRect frame = container.frame;
    frame.origin.y = NSMaxY(frame) - height;
    frame.size.height = height;
    container.frame = frame;
    [container layoutSubtreeIfNeeded];
    NSRect group = NSUnionRect(NSUnionRect(close.frame, minimize.frame), zoom.frame);
    NSPoint target = [bar convertPoint:NSMakePoint(43, NSMaxY(window.contentView.frame) - height / 2) fromView:nil];
    for (NSButton *button in @[close, minimize, zoom]) {
        NSPoint origin = button.frame.origin;
        origin.x += round(target.x - NSMidX(group));
        origin.y += round(target.y - NSMidY(group));
        [button setFrameOrigin:origin];
    }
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
