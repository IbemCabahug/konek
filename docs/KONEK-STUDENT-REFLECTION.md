# What I learned in Konek

*A simulated first-time student's journal · 30 December 2026 · Konek 1.3.1*

**My biggest change was learning what to test next.** At the start, I would have described almost every failure as “the network is down.” By the last exercise, I could say which computer had a problem, which trips still worked, and which setting I wanted to check first.

## The three moments I remember

**I got my first reply without internet access.** I connected two computers with a cable and gave each one an address. The first computer sent a small test message called a ping. The other answered. Neither had a gateway set. That helped me understand why two nearby computers could talk even if neither knew how to reach another network.

**A missing web page was useful evidence.** I asked for the home page and got `200 OK`. Then I asked for `/missing` and got `404 Not Found`. I would have put the second result in the same category as a disconnected cable. This time I could see that the server had actually answered. It just didn't have that page.

**The working computer helped me fix the broken one.** In the last lab, PC1 could reach PC2, and PC2 could reach the server. That gave me a reason to leave the server alone. I compared the two computers. PC1 kept asking for a router at `192.168.1.254`. Nobody answered after three tries. PC2 used `192.168.1.1`, which matched the router. I changed just PC1's gateway and repeated all three tests. All three got replies.

## What I could do with the instructions put away

I built a new network from a blank canvas. I put a router between two PCs and used different addresses from the lesson.

| Computer | Address | Router on its side |
| --- | --- | --- |
| pc1 | `192.168.77.9/26` | `192.168.77.1` |
| pc2 | `192.168.77.90/26` | `192.168.77.65` |

With `/26`, the first group runs from .0 through .63 and the second from .64 through .127. Both PCs could ping each other. I predicted that if I changed only pc1 to `/24`, it would treat .90 as nearby and look for it on the wrong side of the router.

That happened. The packet log showed pc1 asking “who has 192.168.77.90?” three times. The ping failed. I restored `/26`, and both directions worked again. I also exported the network, opened the file in Konek and repeated both pings successfully.

In **Random Outage 6**, both computers had cables, but the switch had put one port in a separate group called VLAN 99. Moving it back to VLAN 1 restored the connection. In **ticket 42**, PC2 actually had no cable. I connected it to the free switch port and checked that PC1 could still reach the server. I solved both without opening hints. I also answered three subnet questions correctly, two about broadcast addresses and one about a network mask.

## Where I still needed help

- The first instructions told me to use **✉ Send**. The toolbar said **Ping**. I had to match those names before I could try the first test.
- I could follow the commands to make routers exchange directions. I would still need the notes to set up OSPF or configure multiple groups on a shared cable from memory. I could explain why traffic took a different path when I turned off a port.
- A saved completion badge didn't tell me whether the network was ready to use again. When I reopened L10 and L12, both showed **1/4**. The PCs needed to request their addresses again. In L12 the computer was still connected to Wi-Fi.

## Lab notebook

The rows follow the order on the course screen. The numbers count the simulator's network checks. Each lab also had one separate practice question.

| Lab | Checks | What I saw or changed |
| --- | ---: | --- |
| B01 | 4/4 | Two PCs exchanged a ping over one cable with no gateway. |
| B02 | 3/3 | H1 reported no route. Adding the nearby router gave it a way out. |
| B03 | 5/5 | .10 and .70 fell in different groups of 64 addresses. Each needed its own nearby gateway. |
| B04 | 3/3 | The prompt changed when I selected a port. Its address and its on/off setting were separate. |
| L01 | 5/5 | The PC remembered an address and a hardware identifier. The switch remembered which port led to that identifier. |
| L02 | 3/3 | Both PCs used /24, but one was in 192.168.20 instead of 192.168.10. I used the first hint and corrected H2. |
| L03 | 8/8 | When sending to a different network, H1 first asked for the router's local hardware address. |
| L04 | 4/4 | Each router needed directions to the network on the other side so the reply could get home. |
| L05 | 4/4 | R1 had the right address on a port that was turned off. Turning it on restored the route. |
| L06 | 5/5 | H1 reached H2 while H3 was isolated in another VLAN, even though all three addresses looked local. |
| L07 | 8/8 | Tags let the router tell which of two VLANs a message belonged to on a shared cable. |
| L09 | 4/4 | Changing the root switch from S3 to S1 moved the blocked port on S2 from p1 to p2. Blocking prevented a loop. |
| L24 | 4/4 | A switch with routing enabled used a virtual address in each VLAN to move traffic between them. |
| L08 | 4/4 | Only the first stop answered at first. Restoring R2's return route produced three replies along the path. |
| L10 | 4/4 | The automatic address server gave H1 and H2 different addresses, .50 and .51. |
| L11 | 3/3 | I looked up a name and requested two pages. The server could answer even when a page was missing. |
| L12 | 4/4 | I joined the right Wi-Fi network, then requested an address. These were separate steps. |
| L13 | 4/4 | After the routers exchanged updates, new routes marked R appeared in both tables. |
| L14 | 6/6 | The route moved from g0/2 to g0/1 after I disabled a link. The ping still worked. I restored the link. |
| L15 | 3/3 | A firewall rule blocked ping. The same server still returned its web page. |
| L16 | 3/3 | The router recorded how it translated the PC's private address into its outside address for the web request. |
| L17 | 4/4 | IPv6 pings worked both ways. The first PC's neighbor list showed the nearby router. |
| L18 | 3/3 | The switch learned one allowed device. The lab's extra test frame was dropped while the port stayed usable. |
| L19 | 3/3 | Restoring routing fixed ping. The page still timed out until I removed the exercise's web traffic block. |
| L20 | 5/5 | Address translation restored IPv4. IPv6 still lost all four pings until I enabled IPv6 routing. Then all four came back. |
| L21 | 5/5 | The laptop reached the office server by address. The desktop also looked up its name and retrieved the page. |
| L22 | 4/4 | I fixed the switch group, address translation and the rule blocking web traffic, testing between changes. |
| L23 | 3/3 | Comparing a working PC with the failing one led me to a single incorrect gateway. |

## How to interpret this run

This was an AI role-play using browser automation on the local web build at commit `2c7d905`, with a fresh profile and a phone-sized viewport. I used the lesson text, command examples, question choices and visible feedback. I consulted the source for student-facing text and controls. I did not use the automated test solutions or set completion records directly. I used one explicit troubleshooting hint in L02. I did not open **Show solution**.

The course recorded **28/28 labs**, including 21 learning labs and seven troubleshooting labs. The final results contained **118/118 network checks** and correct feedback on all 28 practice questions. These are final results. Two automation mistakes required corrections. In L06 some port edits missed their targets. In L22 the wrong Remove button deleted a route, which I restored with Undo. Neither is evidence of a student's mistake.

The course still showed 28/28 after reload. I reopened and checked each saved lab. For L10 I ran `ipconfig /renew` on H1 and H2, and for L12 on H1. Both returned to 4/4. The other 26 passed when reopened.

The accompanying ZIP contains the network exports, completion screenshot, visible grading results and recheck log. Extract it and use **Import JSON** on the Konek home screen to open one network at a time. Start with `networks/two-subnets.json` to repeat my experiment. The files contain simulated network settings, including the lessons' sample Wi-Fi credentials. They do not transfer course credit.

I brought prior technical knowledge to the role. The app's rank and these scores cannot measure a new student's confidence, unaided recall or skill with physical equipment. A useful follow-up would be to give a first-time learner a different broken network a few days later and ask them to explain their first test before showing any hints.
